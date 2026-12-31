import { inpaint, harmonic } from "./inpaint.js";
onmessage = ({ data: { id, rgba, w, h, mask, plain } }) => {
  const out = plain ? harmonic(rgba, w, h, mask) : inpaint(rgba, w, h, mask, (p) => postMessage({ id, p }));
  postMessage({ id, out }, [out.buffer]);
};
