"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Poll, Option } from "@/lib/types";
import { ArrowLeft, BarChart3, Loader2, Users, AlertCircle, CheckCircle2, Share2, Link } from "lucide-react";

export default function PollClient({ id }: { id: string }) {
    const router = useRouter();

    const [poll, setPoll] = useState<Poll | null>(null);
    const [options, setOptions] = useState<Option[]>([]);
    const [loading, setLoading] = useState(true);
    const [notFound, setNotFound] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [votingId, setVotingId] = useState<string | null>(null);
    const [hasVoted, setHasVoted] = useState(false);
    const [voteError, setVoteError] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    const totalVotes = options.reduce((sum, o) => sum + (o.vote_count ?? 0), 0);

    // Fetch just the options (reusable for refetching)
    const fetchOptions = useCallback(async () => {
        const supabase = createClient();
        const { data: optionsData } = await supabase
            .from("options")
            .select("*")
            .eq("poll_id", id)
            .order("text", { ascending: true });
        if (optionsData) setOptions(optionsData);
    }, [id]);

    // Fetch poll + options on mount
    const fetchPoll = useCallback(async () => {
        try {
            const supabase = createClient();

            const { data: pollData, error: pollError } = await supabase
                .from("polls")
                .select("*")
                .eq("id", id)
                .single();

            if (pollError || !pollData) {
                setNotFound(true);
                setLoading(false);
                return;
            }

            const { data: optionsData, error: optionsError } = await supabase
                .from("options")
                .select("*")
                .eq("poll_id", id)
                .order("text", { ascending: true });

            if (optionsError) throw optionsError;

            setPoll(pollData);
            setOptions(optionsData ?? []);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : "Failed to load poll.";
            setError(message);
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        fetchPoll();
    }, [fetchPoll]);

    // Check localStorage on mount for previous vote
    useEffect(() => {
        if (id && typeof window !== "undefined") {
            const voted = localStorage.getItem(`poll_voted_${id}`);
            if (voted) setHasVoted(true);
        }
    }, [id]);

    // Subscribe to Supabase Realtime — trigger a refetch when changes happen
    useEffect(() => {
        const supabase = createClient();

        const channel = supabase
            .channel(`poll-${id}-options`)
            .on(
                "postgres_changes",
                {
                    event: "*",
                    schema: "public",
                    table: "options",
                    filter: `poll_id=eq.${id}`,
                },
                () => {
                    // Refetch all options on any change instead of direct state mutation
                    fetchOptions();
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [id, fetchOptions]);

    // Polling fallback — ensures UI updates even if Realtime WebSocket isn't connected
    useEffect(() => {
        const interval = setInterval(() => {
            fetchOptions();
        }, 5000);

        return () => clearInterval(interval);
    }, [fetchOptions]);

    // ── Vote handler ─────────────────────────────────────────────
    const handleVote = async (optionId: string) => {
        if (hasVoted || votingId) return;
        setVotingId(optionId);
        setVoteError(null);

        // Optimistic UI update — immediately show +1
        setOptions((prev) =>
            prev.map((o) =>
                o.id === optionId ? { ...o, vote_count: (o.vote_count ?? 0) + 1 } : o
            )
        );

        try {
            const res = await fetch("/api/vote", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ pollId: id, optionId }),
            });

            const data = await res.json();

            if (!res.ok) {
                // Revert optimistic update on error
                setOptions((prev) =>
                    prev.map((o) =>
                        o.id === optionId ? { ...o, vote_count: (o.vote_count ?? 1) - 1 } : o
                    )
                );
                setVoteError(data.error || "Failed to vote.");
                return;
            }

            setHasVoted(true);
            localStorage.setItem(`poll_voted_${id}`, "true");

            // Refetch options to sync with actual DB values
            await fetchOptions();
        } catch {
            // Revert optimistic update on network error
            setOptions((prev) =>
                prev.map((o) =>
                    o.id === optionId ? { ...o, vote_count: (o.vote_count ?? 1) - 1 } : o
                )
            );
            setVoteError("Network error. Please try again.");
        } finally {
            setVotingId(null);
        }
    };

    if (loading) {
        return (
            <main className="min-h-screen flex items-center justify-center bg-background px-4">
                <div className="flex flex-col items-center gap-3 text-muted-foreground">
                    <Loader2 className="w-8 h-8 animate-spin" />
                    <p className="text-sm">Loading poll…</p>
                </div>
            </main>
        );
    }

    if (notFound) {
        return (
            <main className="min-h-screen flex items-center justify-center bg-background px-4">
                <div className="text-center space-y-4">
                    <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-destructive/10">
                        <AlertCircle className="w-8 h-8 text-destructive" />
                    </div>
                    <h1 className="text-2xl font-bold text-foreground">Poll Not Found</h1>
                    <p className="text-muted-foreground text-sm">
                        This poll doesn&apos;t exist or may have been deleted.
                    </p>
                    <button
                        onClick={() => router.push("/")}
                        className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:text-primary/80 transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        Create a new poll
                    </button>
                </div>
            </main>
        );
    }

    if (error) {
        return (
            <main className="min-h-screen flex items-center justify-center bg-background px-4">
                <div className="rounded-2xl border border-destructive/20 bg-destructive/5 p-6 max-w-md text-center space-y-3">
                    <AlertCircle className="w-8 h-8 text-destructive mx-auto" />
                    <p className="text-sm text-destructive">{error}</p>
                    <button
                        onClick={() => {
                            setError(null);
                            setLoading(true);
                            fetchPoll();
                        }}
                        className="text-sm font-medium text-primary hover:text-primary/80 transition-colors"
                    >
                        Try again
                    </button>
                </div>
            </main>
        );
    }

    return (
        <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-muted/40 px-4 py-12">
            <div className="w-full max-w-lg">
                {/* Back link */}
                <button
                    onClick={() => router.push("/")}
                    className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6"
                >
                    <ArrowLeft className="w-4 h-4" />
                    New Poll
                </button>

                {/* Poll Card */}
                <div className="rounded-2xl border border-border bg-card shadow-xl shadow-black/5 p-6 sm:p-8 space-y-6">
                    {/* Header */}
                    <div>
                        <div className="flex items-center gap-2 text-muted-foreground mb-3">
                            <BarChart3 className="w-4 h-4" />
                            <span className="text-xs font-medium uppercase tracking-wider">
                                Live Poll
                            </span>
                            <span className="relative flex h-2 w-2 ml-1">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                            </span>
                        </div>

                        <h1 className="text-2xl font-bold tracking-tight text-foreground">
                            {poll?.question}
                        </h1>

                        <div className="flex items-center gap-1.5 mt-3 text-sm text-muted-foreground">
                            <Users className="w-4 h-4" />
                            <span>
                                {totalVotes} {totalVotes === 1 ? "vote" : "votes"}
                            </span>
                        </div>
                    </div>

                    {/* Vote feedback */}
                    {voteError && (
                        <div className="rounded-lg bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive">
                            {voteError}
                        </div>
                    )}
                    {hasVoted && !voteError && (
                        <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4" />
                            Your vote has been recorded!
                        </div>
                    )}

                    {/* Options */}
                    <div className="space-y-3">
                        {options.map((option) => {
                            const count = option.vote_count ?? 0;
                            const percentage = totalVotes > 0 ? (count / totalVotes) * 100 : 0;

                            const isVoting = votingId === option.id;

                            return (
                                <button
                                    key={option.id}
                                    onClick={() => handleVote(option.id)}
                                    disabled={hasVoted || !!votingId}
                                    className={`relative w-full text-left overflow-hidden rounded-xl border p-4 transition-all ${hasVoted
                                        ? "border-border cursor-default"
                                        : "border-border hover:border-primary/50 hover:shadow-md cursor-pointer"
                                        } bg-background disabled:opacity-80`}
                                >
                                    {/* Progress bar background */}
                                    <div
                                        className="absolute inset-0 bg-primary/5 transition-all duration-500 ease-out"
                                        style={{ width: `${percentage}%` }}
                                    />

                                    {/* Content */}
                                    <div className="relative flex items-center justify-between gap-4">
                                        <span className="font-medium text-sm text-foreground flex items-center gap-2">
                                            {isVoting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                            {option.text}
                                        </span>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <span className="text-xs text-muted-foreground tabular-nums">
                                                {percentage.toFixed(1)}%
                                            </span>
                                            <span className="text-sm font-semibold text-foreground tabular-nums min-w-[2ch] text-right">
                                                {count}
                                            </span>
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Share Button */}
                <div className="flex items-center justify-center mt-6 gap-4">
                    <button
                        onClick={() => {
                            navigator.clipboard.writeText(window.location.href);
                            setCopied(true);
                            setTimeout(() => setCopied(false), 2000);
                        }}
                        className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted transition-colors shadow-sm"
                    >
                        {copied ? (
                            <>
                                <Link className="w-4 h-4 text-emerald-500" />
                                Link Copied!
                            </>
                        ) : (
                            <>
                                <Share2 className="w-4 h-4" />
                                Share Poll
                            </>
                        )}
                    </button>
                </div>

                <p className="text-center text-xs text-muted-foreground mt-4">
                    Results update in real time — no refresh needed.
                </p>
            </div>
        </main>
    );
}
