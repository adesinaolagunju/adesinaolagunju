"use client";
import { useState } from "react";

export function ConsentVideo({ id }: { id: string }) {
  const [allowed, setAllowed] = useState(false);
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
  return allowed ? <iframe className="professional-video" title="Approved video" loading="lazy"
    src={`https://www.youtube-nocookie.com/embed/${id}`} allow="encrypted-media; picture-in-picture" allowFullScreen /> :
    <button type="button" className="ds-button ds-button-secondary" onClick={() => setAllowed(true)}>
      Load video from YouTube
    </button>;
}
