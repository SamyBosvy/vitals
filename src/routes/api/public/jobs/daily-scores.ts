import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { snapshotScores } from "@/lib/scores.server";

export const Route = createFileRoute("/api/public/jobs/daily-scores")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const count = await snapshotScores({ fromJob: true });
        return Response.json({ success: true, count });
      },
    },
  },
});
