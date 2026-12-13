export const face = (r: boolean, i: number) => (
  <div
    role="img"
    aria-label={r ? "Bu Rani" : "Pak Arif"}
    className={"face " + (r ? "rani" : "arif")}
    style={{
      backgroundPosition: (i % 3) * 50 + "% " + (i > 2 ? 100 : 0) + "%",
    }}
  />
);
