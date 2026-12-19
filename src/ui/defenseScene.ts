import * as T from "three";

// Camera-space modelling units are half-resolution reference pixels.
// Set depth independently for every profile, then project UVs once at rest.
export function mount(
  host: HTMLElement,
  url: string,
  pose: () => { speaking: boolean; listening: boolean },
  fail: () => void,
) {
  const renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  const canvas = renderer.domElement;
  canvas.addEventListener("webglcontextlost", fail);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(26, 1, 10, 2500);
  camera.position.z = 1000;
  const head = new T.Group();
  head.position.set(-5, 58, 0);
  scene.add(head);
  const texture = new T.TextureLoader().load(
    url,
    () => {
      loaded = true;
    },
    undefined,
    fail,
  );
  texture.colorSpace = T.SRGBColorSpace;
  const skin = new T.MeshBasicMaterial({ map: texture, side: T.DoubleSide });
  const point = (x: number, y: number, z: number) =>
    new T.Vector3((x - 418) * (1 - z / 1000), (235 - y) * (1 - z / 1000), z);
  // Elliptical cross sections with separate front/back geometry and nasal ridge.
  type Ring = [number, number, number, number];
  function form(
    parent: T.Group | T.Scene,
    profile: Ring[],
    z: number,
    face = false,
  ) {
    const pos: number[] = [],
      uv: number[] = [],
      indices: number[] = [];
    const n = 64;
    profile.forEach(([y, l, r, depth], j) => {
      for (let i = 0; i <= n; i++) {
        const a = (i * 2 * Math.PI) / n;
        const x = (l + r) / 2 + ((r - l) / 2) * Math.sin(a);
        const ridge = face
          ? 14 * Math.exp(-(((x - 414) / 9) ** 2 + ((y - 146) / 16) ** 2))
          : 0;
        const v = point(x, y, z + (depth + ridge) * Math.cos(a)).sub(
          parent.position,
        );
        pos.push(v.x, v.y, v.z);
        uv.push(x / 836, 1 - y / 470.5);
        const k = j * (n + 1) + i;
        if (i < n && j)
          indices.push(k - n - 1, k, k + 1, k - n - 1, k + 1, k - n);
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    parent.add(new T.Mesh(g, skin));
  }
  function panel(
    l: number,
    t: number,
    r: number,
    b: number,
    z: number,
    end = z,
  ) {
    const g = new T.PlaneGeometry(1, 1, 48, 48);
    const pos = g.attributes.position,
      uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const f = 1 - uv.getY(i),
        x = l + (r - l) * uv.getX(i),
        y = t + (b - t) * f;
      const v = point(x, y, z + f * (end - z));
      pos.setXYZ(i, v.x, v.y, v.z);
      uv.setXY(i, x / 836, 1 - y / 470.5);
    }
    scene.add(new T.Mesh(g, skin));
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
  ) {
    const m = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      new T.MeshStandardMaterial({ color, roughness: 0.62 }),
    );
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  }
  scene.add(new T.HemisphereLight(0xfff2df, 0x904523, 1.3));
  const sun = new T.DirectionalLight(0xffe2b4, 2.1);
  sun.position.set(-350, 320, 200);
  scene.add(sun);
  box(0, 0, -580, 2050, 1200, 35, 0x24372f);
  for (const side of [-1, 1]) {
    box(side * 790, 0, -300, 40, 1100, 720, 0x5b381d);
    for (let i = 0; i < 8; i++)
      box(side * (201 + i * 23), 0, -525, 12, 880, 30, 0x845335);
  }
  panel(0, 0, 290, 380, -425);
  panel(525, 0, 836, 380, -425);
  form(
    scene,
    [
      [181, 323, 559, 5],
      [187, 306, 576, 20],
      [202, 302, 581, 24],
      [379, 300, 590, 25],
    ],
    -155,
  );
  // Desk surface recedes from foreground to the examiner.
  panel(0, 379, 836, 471, 15, 320);
  box(0, -220, 270, 1120, 50, 474, 0x65371d);
  form(
    scene,
    [
      [166, 389, 454, 24],
      [183, 387, 457, 31],
      [202, 369, 475, 37],
      [247, 410, 433, 10],
    ],
    -1,
  );
  form(
    scene,
    [
      [183, 381, 461, 16],
      [198, 340, 516, 44],
      [213, 311, 551, 63],
      [238, 293, 572, 68],
      [311, 313, 567, 74],
      [385, 330, 547, 64],
    ],
    -45,
  );
  form(
    scene,
    [
      [215, 314, 351, 14],
      [245, 288, 357, 33],
      [302, 249, 332, 39],
      [351, 215, 324, 37],
      [378, 220, 318, 24],
      [390, 250, 298, 6],
    ],
    10,
  );
  form(
    scene,
    [
      [207, 506, 535, 10],
      [232, 495, 562, 27],
      [300, 511, 602, 35],
      [336, 516, 622, 34],
      [371, 520, 624, 27],
      [382, 513, 591, 14],
    ],
    10,
  );
  form(
    scene,
    [
      [330, 548, 605, 8],
      [347, 498, 623, 24],
      [370, 490, 622, 24],
      [382, 493, 584, 8],
    ],
    68,
  );
  form(
    scene,
    [
      [339, 287, 301, 4],
      [344, 275, 311, 14],
      [361, 270, 332, 23],
      [380, 270, 338, 21],
      [394, 281, 326, 6],
    ],
    105,
  );
  form(
    scene,
    [
      [344, 447, 483, 7],
      [351, 433, 500, 13],
      [375, 414, 509, 18],
      [386, 406, 472, 5],
    ],
    103,
  );
  form(
    head,
    [
      [46, 394, 419, 2],
      [51, 381, 435, 28],
      [62, 365, 453, 43],
      [82, 351, 464, 53],
      [99, 346, 470, 59],
      [114, 350, 468, 58],
      [122, 356, 470, 55],
      [130, 358, 471, 55],
      [142, 360, 469, 55],
      [150, 365, 464, 54],
      [155, 371, 461, 52],
      [171, 381, 453, 43],
      [185, 391, 444, 34],
      [194, 403, 434, 16],
      [197, 413, 424, 3],
    ],
    12,
    true,
  );
  // Laptop lid and glass.
  panel(289, 318, 313, 347, 150);
  form(
    scene,
    [
      [265, 683, 820, 3],
      [272, 675, 825, 5],
      [379, 639, 784, 6],
      [391, 632, 773, 3],
    ],
    170,
  );
  form(
    scene,
    [
      [335, 147, 198, 10],
      [339, 145, 200, 22],
      [402, 148, 198, 19],
      [408, 151, 195, 5],
    ],
    230,
  );
  let loaded = false,
    disposed = false,
    frame = 0,
    last = -1000;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.fov =
      (2 * Math.atan(Math.min(470, 835 / camera.aspect) / 2000) * 180) /
      Math.PI;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    renderer.setSize(w, h, false);
    last = -1000;
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  function draw(ms: number) {
    if (disposed) return;
    frame = requestAnimationFrame(draw);
    if (
      !loaded ||
      document.hidden ||
      ms - last < 50 ||
      (reduce.matches && last >= 0)
    )
      return;
    last = ms;
    const t = ms / 1000,
      { speaking, listening } = pose();
    const nod = listening
      ? Math.pow(Math.max(0, Math.cos(t * 1.17)), 18) * 0.08
      : 0;
    const pitch = reduce.matches
      ? 0
      : nod + (speaking ? 0.025 * Math.sin(t * 5) : 0.009 * Math.sin(t * 1.9));
    head.rotation.x = T.MathUtils.lerp(head.rotation.x, pitch, 0.22);
    head.rotation.y = reduce.matches
      ? 0
      : Math.sin(t * 0.85) * (speaking ? 0.036 : 0.018);
    renderer.render(scene, camera);
    if (!canvas.parentElement) host.append(canvas);
  }
  frame = requestAnimationFrame(draw);
  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    canvas.removeEventListener("webglcontextlost", fail);
    scene.traverse((m) => {
      if (m instanceof T.Mesh) {
        m.geometry.dispose();
        if (m.material !== skin) m.material.dispose();
      }
    });
    skin.dispose();
    texture.dispose();
    renderer.dispose();
    canvas.remove();
  };
}
