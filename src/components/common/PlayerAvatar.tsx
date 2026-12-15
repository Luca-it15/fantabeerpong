export function PlayerAvatar({ imageUrl, label }: { imageUrl?: string | null; label: string }) {
  return imageUrl ? <img alt={label} className="player-avatar" src={imageUrl} /> : <div className="player-avatar placeholder">{label.slice(0, 1)}</div>;
}
