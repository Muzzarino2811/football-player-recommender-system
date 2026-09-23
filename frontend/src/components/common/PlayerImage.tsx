type PlayerImageProps = {
  src?: string | null;
  name?: string | null;
  className?: string;
};

export function PlayerImage({ src, name, className = "" }: PlayerImageProps) {
  const initials =
    name
      ?.split(" ")
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "P";

  if (src) {
    return (
      <img
        src={src}
        alt={name || "Player"}
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_top,#f5490033,transparent_45%),linear-gradient(180deg,#27272a,#09090b)] ${className}`}
    >
      <div className="flex size-16 items-center justify-center rounded-full border border-[#f54900]/30 bg-[#f54900]/10 text-lg font-bold text-[#f54900]">
        {initials}
      </div>
    </div>
  );
}