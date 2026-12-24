import { Picture } from "./scene/Drawing";
import "./moment.css";

/** An empty screen with a drawing: what is missing, and what to do about it. */
export function Moment({ art, title, children }: { art: "box" | "lost" | "waiting"; title: string; children?: React.ReactNode }) {
  return (
    <div className="empty moment">
      <Picture art={art} width={190} />
      <h2>{title}</h2>
      {children}
    </div>
  );
}

/** Loading: the tiles of the studio's logo fly in and make the heart. */
export function LoadingHeart() {
  return (
    <div className="loading" role="status">
      <Picture art="heart" width={150} />
      <span className="sr-only">Loading</span>
    </div>
  );
}
