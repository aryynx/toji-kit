// Two crossed katanas, painted white on black. The shader reads this picture as a stencil.

function katana(pen: CanvasRenderingContext2D, length: number) {
  const width = length * 0.017;
  // Points run along the sword from the end of the handle (0) to the tip (1), with the gentle curve of the blade.
  const y = (t: number) => -Math.sin(Math.PI * t) * length * 0.035;
  const band = (from: number, to: number, top: (t: number) => number, bottom: (t: number) => number) => {
    pen.beginPath();
    for (let i = 0; i <= 60; i++) {
      const t = from + ((to - from) * i) / 60;
      pen.lineTo(t * length, y(t) + top(t));
    }
    for (let i = 60; i >= 0; i--) {
      const t = from + ((to - from) * i) / 60;
      pen.lineTo(t * length, y(t) + bottom(t));
    }
    pen.fill();
  };

  pen.fillStyle = "#fff";
  band(0, 0.018, () => -width * 0.8, () => width * 0.8); // pommel cap
  band(0.022, 0.235, () => -width * 0.62, () => width * 0.62); // handle
  pen.fillStyle = "#000";
  for (let t = 0.04; t < 0.22; t += 0.028) {
    pen.beginPath(); // the diamonds left between the crossed cords
    pen.moveTo((t - 0.009) * length, y(t));
    pen.lineTo(t * length, y(t) - width * 0.38);
    pen.lineTo((t + 0.009) * length, y(t));
    pen.lineTo(t * length, y(t) + width * 0.38);
    pen.fill();
  }

  pen.fillStyle = "#fff";
  pen.beginPath(); // guard
  pen.ellipse(0.248 * length, y(0.248), width * 0.45, width * 2.1, 0, 0, Math.PI * 2);
  pen.fill();
  band(0.256, 0.285, () => -width * 0.62, () => width * 0.55); // collar
  // Blade: narrows a little, then sweeps into the point.
  const taper = (t: number) => (t < 0.93 ? 1 - (t - 0.29) * 0.3 : (1 - t) / 0.07 * 0.81);
  band(0.289, 1, (t) => -width * 0.5 * taper(t), (t) => width * 0.5 * (t < 0.93 ? taper(t) : Math.sqrt(Math.max(0, taper(t)))));

  pen.strokeStyle = "#000"; // the wavy temper line
  pen.lineWidth = Math.max(1, width * 0.09);
  pen.beginPath();
  for (let i = 0; i <= 160; i++) {
    const t = 0.3 + (0.62 * i) / 160;
    pen.lineTo(t * length, y(t) + width * (0.13 + 0.07 * Math.sin(i * 0.8)));
  }
  pen.stroke();
}

export function paintKatanas(width: number, height: number): HTMLCanvasElement {
  const picture = document.createElement("canvas");
  picture.width = width;
  picture.height = height;
  const pen = picture.getContext("2d")!;
  pen.fillStyle = "#000";
  pen.fillRect(0, 0, width, height);

  // Steeper on a tall screen, flatter on a wide one.
  const angle = Math.min(1.05, Math.max(0.55, Math.atan2(height, width)));
  const length = Math.min(Math.hypot(width, height) * 0.86, (height * 0.92) / Math.sin(angle));
  for (const side of [1, -1]) {
    pen.save();
    pen.translate(width / 2, height * 0.52);
    pen.scale(side, 1); // the second sword mirrors the first
    pen.rotate(-angle);
    pen.translate(-length / 2, 0);
    katana(pen, length);
    pen.restore();
  }
  return picture;
}
