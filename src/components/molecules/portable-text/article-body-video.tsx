import type { PostBodyVideo as PostBodyVideoValue } from "@/sanity/sanity.types";

type VideoValue = PostBodyVideoValue & { videoUrl?: string | null };

export function PostBodyVideo({ value }: { value: VideoValue }) {
  if (!value.videoUrl) return null;

  return (
    <video
      aria-label={value.label}
      className="rounded-small mt-5 h-auto w-full border border-white/10 md:mt-6"
      controls
      playsInline
      preload="metadata"
    >
      <source src={value.videoUrl} type="video/mp4" />
    </video>
  );
}
