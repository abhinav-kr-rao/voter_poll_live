import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
    try {
        const { pollId, optionId } = await request.json();

        if (!pollId || !optionId) {
            return NextResponse.json(
                { error: "pollId and optionId are required." },
                { status: 400 }
            );
        }

        // Get user IP from request headers
        const forwarded = request.headers.get("x-forwarded-for");
        const ip = forwarded?.split(",")[0]?.trim() || "unknown";

        const supabase = await createClient();

        // Try to insert a vote row — unique(poll_id, ip_address) prevents duplicates
        const { error: voteError } = await supabase
            .from("votes")
            .insert({ poll_id: pollId, ip_address: ip });

        if (voteError) {
            // Unique constraint violation → user already voted
            if (voteError.code === "23505") {
                return NextResponse.json(
                    { error: "You have already voted on this poll." },
                    { status: 403 }
                );
            }
            throw voteError;
        }

        // Safely increment the vote count via RPC
        const { data: rpcData, error: rpcError } = await supabase.rpc("increment_vote", {
            option_id: optionId,
        });

        // console.log("RPC result:", { rpcData, rpcError });

        if (rpcError) throw rpcError;

        return NextResponse.json({ success: true });
    } catch (err: unknown) {
        console.error("Vote error:", err);
        const message =
            err instanceof Error ? err.message : "Something went wrong.";
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
