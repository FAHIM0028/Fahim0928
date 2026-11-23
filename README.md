<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ALL RESOLVED BY SIYAM VIRUS 🚩</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      min-height: 100vh;
      background: radial-gradient(circle at top, #0b132b 0%, #05070f 65%, #020308 100%);
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: "Segoe UI", system-ui, sans-serif;
      color: #fff;
    }

    canvas#lightningCanvas {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      z-index: 1;
      pointer-events: none;
    }

    .flash-overlay {
      position: fixed;
      inset: 0;
      background: rgba(140, 210, 255, 0.22);
      opacity: 0;
      z-index: 2;
      pointer-events: none;
      transition: opacity 0.08s ease;
    }

    .showcase-card {
      position: relative;
      z-index: 3;
      text-align: center;
      padding: 28px 24px;
      border-radius: 22px;
      background: rgba(8, 13, 28, 0.72);
      border: 1px solid rgba(56, 189, 248, 0.35);
      box-shadow: 0 0 35px rgba(14, 165, 233, 0.25), inset 0 0 20px rgba(56, 189, 248, 0.08);
      backdrop-filter: blur(8px);
      max-width: 440px;
      width: 90%;
    }

    .avatar-wrap {
      position: relative;
      width: 148px;
      height: 148px;
      margin: 0 auto 20px;
      border-radius: 50%;
      padding: 4px;
      background: linear-gradient(135deg, #38bdf8, #facc15, #ef4444, #38bdf8);
      box-shadow: 0 0 25px rgba(56, 189, 248, 0.7), 0 0 45px rgba(250, 204, 21, 0.35);
      animation: pulseGlow 1.8s infinite alternate;
    }

    .avatar-wrap img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      border-radius: 50%;
      display: block;
      background: #0f172a;
    }

    .resolved-title {
      font-size: clamp(1.15rem, 4vw, 1.65rem);
      font-weight: 800;
      letter-spacing: 1.5px;
      text-transform: uppercase;
      color: #f8fafc;
      text-shadow:
        0 0 8px #38bdf8,
        0 0 18px #0284c7,
        0 0 32px rgba(250, 204, 21, 0.65);
      animation: currentFlicker 2.4s infinite;
    }

    @keyframes pulseGlow {
      0% {
        transform: scale(1);
        box-shadow: 0 0 20px rgba(56, 189, 248, 0.65);
      }
      100% {
        transform: scale(1.03);
        box-shadow: 0 0 34px rgba(250, 204, 21, 0.75), 0 0 55px rgba(56, 189, 248, 0.5);
      }
    }

    @keyframes currentFlicker {
      0%, 19%, 21%, 23%, 25%, 54%, 56%, 100% {
        opacity: 1;
      }
      20%, 24%, 55% {
        opacity: 0.72;
      }
    }
  </style>
</head>
<body>
  <canvas id="lightningCanvas"></canvas>
  <div class="flash-overlay" id="flashOverlay"></div>

  <main class="showcase-card">
    <div class="avatar-wrap">
      <!-- নিচের YOUR_PIC_URL_HERE এর জায়গায় আপনার ছবির লিংক দিন -->
      <img id="userPic" src="YOUR_PIC_URL_HERE" alt="Siyam Virus" />
    </div>
    <h1 class="resolved-title">ALL RESOLVED BY SIYAM VIRUS 🚩</h1>
  </main>

  <script>
    const canvas = document.getElementById("lightningCanvas");
    const ctx = canvas.getContext("2d");
    const flashEl = document.getElementById("flashOverlay");

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener("resize", resize);

    const bolts = [];
    const sparks = [];

    function createBolt(startX, startY, endY, segments = 18, spread = 42, alpha = 1) {
      const points = [{ x: startX, y: startY }];
      let curX = startX;
      let curY = startY;
      const stepY = (endY - startY) / segments;

      for (let i = 1; i <= segments; i++) {
        curY += stepY;
        curX += (Math.random() - 0.5) * spread;
        points.push({ x: curX, y: curY });

        if (Math.random() < 0.24 && i < segments - 2) {
          const branch = [];
          let bx = curX;
          let by = curY;
          for (let b = 0; b < 5; b++) {
            bx += (Math.random() - 0.5) * 34;
            by += stepY * 0.75;
            branch.push({ x: bx, y: by });
          }
          bolts.push({ points: branch, alpha: alpha * 0.65, width: 1.5, life: 1 });
        }
      }

      bolts.push({ points, alpha, width: 3.2, life: 1 });

      const lastPt = points[points.length - 1];
      for (let s = 0; s < 16; s++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.5 + Math.random() * 5.5;
        sparks.push({
          x: lastPt.x,
          y: lastPt.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.5,
          life: 1,
          color: Math.random() > 0.4 ? "#38bdf8" : "#facc15"
        });
      }

      flashEl.style.opacity = String(Math.min(0.45, alpha * 0.35));
      setTimeout(() => {
        flashEl.style.opacity = "0";
      }, 75);
    }

    setInterval(() => {
      const x = Math.random() * canvas.width;
      const targetY = canvas.height * (0.45 + Math.random() * 0.45);
      createBolt(x, 0, targetY, 20, 48, 0.95);
    }, 950);

    function animate() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = bolts.length - 1; i >= 0; i--) {
        const bolt = bolts[i];
        ctx.save();
        ctx.beginPath();
        bolt.points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.strokeStyle = `rgba(125, 211, 252, ${bolt.alpha * bolt.life})`;
        ctx.lineWidth = bolt.width;
        ctx.shadowColor = "#38bdf8";
        ctx.shadowBlur = 22;
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 255, 255, ${bolt.alpha * bolt.life})`;
        ctx.lineWidth = Math.max(1, bolt.width * 0.42);
        ctx.stroke();
        ctx.restore();

        bolt.life -= 0.065;
        if (bolt.life <= 0) bolts.splice(i, 1);
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.14;
        sp.life -= 0.03;

        if (sp.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = Math.max(0, sp.life);
        ctx.shadowColor = sp.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      requestAnimationFrame(animate);
    }

    animate();
  </script>
</body>
</html>
