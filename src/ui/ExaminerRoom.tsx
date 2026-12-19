import { useEffect, useRef, useState } from "react";
import image from "../assets/sidang.webp";

let flatPreference = false;
export function ExaminerRoom({
  speaking = false,
  listening = false,
}: {
  speaking?: boolean;
  listening?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const state = useRef({ speaking, listening });
  const [flat, setFlat] = useState(() => flatPreference);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    state.current = { speaking, listening };
  }, [speaking, listening]);
  useEffect(() => {
    const target = host.current;
    if (!target || flat || failed) return;
    let closed = false,
      dispose: (() => void) | undefined;
    const fail = () => {
      if (!closed) setFailed(true);
    };
    import("./defenseScene")
      .then(({ mount }) => {
        if (!closed) dispose = mount(target, image, () => state.current, fail);
      })
      .catch(fail);
    return () => {
      closed = true;
      dispose?.();
    };
  }, [flat, failed]);
  return (
    <div className="examiner-room">
      <div ref={host} role="img" aria-label="Pak Arif di ruang sidang" />
      {!failed && (
        <button
          className="view-toggle"
          onClick={() => {
            flatPreference = !flat;
            setFlat(!flat);
          }}
        >
          {flat ? "Tampilan 3D" : "Gambar statis"}
        </button>
      )}
    </div>
  );
}
