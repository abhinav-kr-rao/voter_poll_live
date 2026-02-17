import { Suspense } from "react";
import { Loader2 } from "lucide-react";

function PollFallback() {
    return (
        <main className="min-h-screen flex items-center justify-center bg-background px-4">
            <div className="flex flex-col items-center gap-3 text-muted-foreground">
                <Loader2 className="w-8 h-8 animate-spin" />
                <p className="text-sm">Loading poll…</p>
            </div>
        </main>
    );
}

export default function PollLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return <Suspense fallback={<PollFallback />}>{children}</Suspense>;
}
