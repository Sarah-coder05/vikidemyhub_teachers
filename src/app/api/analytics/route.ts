import { connection } from "next/server";
import { validMeasurementId } from "@/lib/analytics/rules";

/**
 * The GA4 Measurement ID, read at request time from GA_MEASUREMENT_ID (a Cloud Run setting), so it can be set or
 * changed without rebuilding the site. No ID set means no cookie banner and no analytics.
 */
export async function GET() {
  await connection();
  return Response.json(
    { id: validMeasurementId(process.env.GA_MEASUREMENT_ID) },
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
}
