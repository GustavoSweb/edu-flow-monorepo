export function watchedEnough({ duration, played }: Pick<HTMLVideoElement, "duration" | "played">) {
  if (!Number.isFinite(duration) || duration <= 0) return false;
  let viewed = 0;
  for (let index = 0; index < played.length; index++) {
    viewed += played.end(index) - played.start(index);
  }
  return viewed >= duration * 0.9;
}
