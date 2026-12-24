"use client";

import { useState } from "react";

const placeholder = "/properties/photo-unavailable.svg";

function Photo({ src, alt }: { src: string | null | undefined; alt: string }) {
  const [failed, setFailed] = useState(false);
  const safeSrc = src && (/^\/(?!\/)[^\\\\]/.test(src) || /^https:\/\//i.test(src)) ? src : null;
  return (
    // A native image handles unknown or expired MLS URLs at runtime without a Next image-domain exception.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={!failed && safeSrc ? safeSrc : placeholder} alt={alt}
      onError={() => setFailed(true)} loading="lazy"
      width={800} height={450} className="absolute inset-0 h-full w-full object-cover" />
  );
}

export default function ResilientImage(props: { src: string | null | undefined; alt: string }) {
  return <Photo key={props.src ?? ""} {...props} />;
}
