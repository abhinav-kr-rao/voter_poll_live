"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Plus, Trash2, Vote, Loader2 } from "lucide-react";

export default function Home() {
  const router = useRouter();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addOption = () => {
    setOptions([...options, ""]);
  };

  const removeOption = (index: number) => {
    if (options.length <= 2) return;
    setOptions(options.filter((_, i) => i !== index));
  };

  const updateOption = (index: number, value: string) => {
    const updated = [...options];
    updated[index] = value;
    setOptions(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validation
    const trimmedQuestion = question.trim();
    const trimmedOptions = options.map((o) => o.trim()).filter((o) => o !== "");

    if (!trimmedQuestion) {
      setError("Please enter a poll question.");
      return;
    }
    if (trimmedOptions.length < 2) {
      setError("Please provide at least 2 options.");
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();

      // 1. Insert the poll
      const { data: poll, error: pollError } = await supabase
        .from("polls")
        .insert({ question: trimmedQuestion })
        .select()
        .single();

      if (pollError) throw pollError;

      // 2. Insert the options using the returned poll_id
      const optionRows = trimmedOptions.map((text) => ({
        poll_id: poll.id,
        text,
      }));

      const { error: optionsError } = await supabase
        .from("options")
        .insert(optionRows);

      if (optionsError) throw optionsError;

      // 3. Redirect to the poll page
      router.push(`/poll/${poll.id}`);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Something went wrong. Please try again.";
      setError(message);
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-muted/40 px-4 py-12">
      <div className="w-full max-w-lg">
        {/* Header */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary/10 mb-5">
            <Vote className="w-8 h-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            Create a Poll
          </h1>
          <p className="mt-2 text-muted-foreground">
            Ask a question, add your options, and share with anyone.
          </p>
        </div>

        {/* Form Card */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-border bg-card shadow-xl shadow-black/5 p-6 sm:p-8 space-y-6"
        >
          {/* Error Alert */}
          {error && (
            <div className="rounded-lg bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive">
              {error}
            </div>
          )}

          {/* Question Input */}
          <div className="space-y-2">
            <label
              htmlFor="question"
              className="block text-sm font-medium text-foreground"
            >
              Poll Question
            </label>
            <input
              id="question"
              type="text"
              placeholder="What should we have for lunch?"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={loading}
              className="w-full rounded-xl border border-input bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background transition-shadow disabled:opacity-50"
            />
          </div>

          {/* Options */}
          <div className="space-y-3">
            <label className="block text-sm font-medium text-foreground">
              Options
            </label>

            {options.map((option, index) => (
              <div key={index} className="flex items-center gap-2">
                <div className="flex items-center justify-center w-7 h-7 rounded-full bg-muted text-muted-foreground text-xs font-semibold shrink-0">
                  {index + 1}
                </div>
                <input
                  type="text"
                  placeholder={`Option ${index + 1}`}
                  value={option}
                  onChange={(e) => updateOption(index, e.target.value)}
                  disabled={loading}
                  className="flex-1 rounded-xl border border-input bg-background px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background transition-shadow disabled:opacity-50"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => removeOption(index)}
                    disabled={loading}
                    className="p-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-50"
                    aria-label={`Remove option ${index + 1}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}

            <button
              type="button"
              onClick={addOption}
              disabled={loading}
              className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:text-primary/80 transition-colors disabled:opacity-50 mt-1"
            >
              <Plus className="w-4 h-4" />
              Add Option
            </button>
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Creating Poll…
              </>
            ) : (
              "Create Poll"
            )}
          </button>
        </form>

        <p className="text-center text-xs text-muted-foreground mt-6">
          Your poll will be shareable via a unique link.
        </p>
      </div>
    </main>
  );
}
