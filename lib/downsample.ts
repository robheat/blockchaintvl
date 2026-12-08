/**
 * Points per chart line. The charts draw into a 720-unit-wide SVG, so a full
 * daily history (3,000+ points for Ethereum) is mostly invisible detail, and
 * every point ships twice: once as SVG path data and once as the chart's
 * props. That made a chain page ~900KB before compression.
 */
export const CHART_MAX_POINTS = 360;

/**
 * Largest-Triangle-Three-Buckets: reduces a date-ascending series to
 * `threshold` points while keeping its visual shape. Unlike taking every Nth
 * point, peaks and troughs survive, and the first and last points are kept
 * exactly, so the chart still ends on the current value.
 */
export function downsample<T extends { date: number; value: number }>(data: T[], threshold = CHART_MAX_POINTS): T[] {
  if (threshold < 3 || data.length <= threshold) return data;

  const sampled: T[] = [data[0]];
  const bucketSize = (data.length - 2) / (threshold - 2);
  let previous = 0;

  for (let i = 0; i < threshold - 2; i++) {
    // Average of the next bucket, used as the third corner of the triangle.
    const nextStart = Math.floor((i + 1) * bucketSize) + 1;
    const nextEnd = Math.min(Math.floor((i + 2) * bucketSize) + 1, data.length);
    let avgDate = 0;
    let avgValue = 0;
    for (let j = nextStart; j < nextEnd; j++) {
      avgDate += data[j].date;
      avgValue += data[j].value;
    }
    const count = Math.max(1, nextEnd - nextStart);
    avgDate /= count;
    avgValue /= count;

    // Keep the point in this bucket that forms the largest triangle.
    const start = Math.floor(i * bucketSize) + 1;
    const end = Math.floor((i + 1) * bucketSize) + 1;
    const a = data[previous];
    let chosen = start;
    let maxArea = -1;
    for (let j = start; j < end; j++) {
      const area = Math.abs((a.date - avgDate) * (data[j].value - a.value) - (a.date - data[j].date) * (avgValue - a.value));
      if (area > maxArea) {
        maxArea = area;
        chosen = j;
      }
    }
    sampled.push(data[chosen]);
    previous = chosen;
  }

  sampled.push(data[data.length - 1]);
  return sampled;
}
