// DramaSphere - Cherry Blossom + Tree Animation
(function() {
  var canvas = document.getElementById('sakura-canvas');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');
  canvas.style.position = 'fixed';
  canvas.style.top = '0';
  canvas.style.left = '0';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.pointerEvents = 'none';
  canvas.style.zIndex = '0';

  var W, H, petals = [], grassBlades = [];
  var windStrength = 0;
  var windTarget = 0;
  var windTimer = 0;

  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
    generateGrass();
  }
  window.addEventListener('resize', resize);
  resize();

  // Wind simulation
  function updateWind() {
    windTimer--;
    if (windTimer <= 0) {
      windTarget = (Math.random() - 0.3) * 1.5;
      windTimer = Math.random() * 200 + 100;
    }
    windStrength += (windTarget - windStrength) * 0.008;
  }

  // Colors
  var petalColors = ['#ffb7d4','#ffc8e0','#ffd6e8','#ff9ec7','#ffaac8','#ffe4ee','#f9a8d4','#fbb6ce'];
  var grassColors = ['#4a1a28','#5c2235','#3d1420','#6b2d3f'];

  // Grass
  function generateGrass() {
    grassBlades = [];
    var count = Math.floor(W / 8);
    for (var i = 0; i < count; i++) {
      grassBlades.push({
        x: Math.random() * W,
        baseY: H,
        height: Math.random() * 35 + 15,
        width: Math.random() * 2 + 1,
        color: grassColors[Math.floor(Math.random() * grassColors.length)],
        sway: Math.random() * Math.PI * 2,
        swaySpeed: Math.random() * 0.03 + 0.01,
        swayAmount: Math.random() * 8 + 3
      });
    }
  }

  function drawGrass() {
    ctx.save();
    grassBlades.forEach(function(g) {
      g.sway += g.swaySpeed;
      var swayX = Math.sin(g.sway) * g.swayAmount + windStrength * 12;
      ctx.beginPath();
      ctx.moveTo(g.x, g.baseY);
      ctx.quadraticCurveTo(
        g.x + swayX * 0.5, g.baseY - g.height * 0.5,
        g.x + swayX, g.baseY - g.height
      );
      ctx.strokeStyle = g.color;
      ctx.lineWidth = g.width;
      ctx.globalAlpha = 0.6;
      ctx.lineCap = 'round';
      ctx.stroke();
    });
    ctx.restore();
  }

  // Ground
  function drawGround() {
    ctx.save();
    var grad = ctx.createLinearGradient(0, H - 40, 0, H);
    grad.addColorStop(0, 'rgba(74,26,40,0.0)');
    grad.addColorStop(0.5, 'rgba(60,15,30,0.4)');
    grad.addColorStop(1, 'rgba(40,8,20,0.7)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, H - 40, W, 40);
    ctx.restore();
  }

  // Tree drawing
  function drawTree(startX, flip, opacity, scale) {
    ctx.save();
    if (flip) {
      ctx.translate(startX, 0);
      ctx.scale(-1, 1);
      startX = 0;
    } else {
      ctx.translate(startX, 0);
      startX = 0;
    }
    ctx.globalAlpha = opacity;
    ctx.scale(scale, scale);

    var trunkSway = windStrength * 5;
    var branchSway = windStrength * 12;

    // Trunk
    ctx.strokeStyle = '#6b3040';
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(60, H / scale);
    ctx.quadraticCurveTo(55 + trunkSway * 0.3, H / scale * 0.7, 70 + trunkSway * 0.7, H / scale * 0.45);
    ctx.quadraticCurveTo(75 + trunkSway, H / scale * 0.28, 85 + trunkSway, H / scale * 0.15);
    ctx.stroke();

    // Main branches
    function drawBranch(x1, y1, x2, y2, w) {
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(
        (x1 + x2) / 2 + branchSway * 0.3,
        (y1 + y2) / 2,
        x2 + branchSway,
        y2
      );
      ctx.stroke();
    }

    ctx.strokeStyle = '#7a3a4a';
    drawBranch(70 + trunkSway * 0.7, H / scale * 0.45, 25, H / scale * 0.18, 9);
    drawBranch(70 + trunkSway * 0.7, H / scale * 0.45, 120, H / scale * 0.13, 9);
    drawBranch(80 + trunkSway, H / scale * 0.28, 45, H / scale * 0.05, 7);
    drawBranch(80 + trunkSway, H / scale * 0.28, 130, H / scale * 0.08, 7);
    drawBranch(85 + trunkSway, H / scale * 0.15, 85, H / scale * -0.02, 5);
    drawBranch(25, H / scale * 0.18, 0, H / scale * 0.05, 5);
    drawBranch(120, H / scale * 0.13, 155, H / scale * 0.06, 5);

    // Blossom clusters
    function blossomCluster(cx, cy, spread, count) {
      for (var i = 0; i < count; i++) {
        var bx = cx + (Math.random() - 0.5) * spread + branchSway * 0.5;
        var by = cy + (Math.random() - 0.5) * spread * 0.6;
        var br = Math.random() * 18 + 8;
        var alpha = Math.random() * 0.3 + 0.55;
        ctx.globalAlpha = opacity * alpha;
        ctx.fillStyle = petalColors[Math.floor(Math.random() * petalColors.length)];
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = opacity;
    blossomCluster(25, H / scale * 0.18, 70, 20);
    blossomCluster(120, H / scale * 0.13, 75, 22);
    blossomCluster(85, H / scale * 0.15, 65, 18);
    blossomCluster(45, H / scale * 0.05, 55, 16);
    blossomCluster(130, H / scale * 0.08, 60, 16);
    blossomCluster(85, H / scale * -0.02, 50, 14);
    blossomCluster(0, H / scale * 0.05, 45, 12);
    blossomCluster(155, H / scale * 0.06, 50, 14);

    ctx.restore();
  }

  // Petals
  function Petal() { this.reset(true); }
  Petal.prototype.reset = function(fromRandom) {
    this.x = Math.random() * W;
    this.y = fromRandom ? Math.random() * H : -20;
    this.r = Math.random() * 5 + 2;
    this.vx = Math.random() * 0.8 - 0.2;
    this.vy = Math.random() * 0.9 + 0.4;
    this.angle = Math.random() * Math.PI * 2;
    this.spin = (Math.random() - 0.5) * 0.06;
    this.opacity = Math.random() * 0.5 + 0.3;
    this.color = petalColors[Math.floor(Math.random() * petalColors.length)];
    this.wobble = Math.random() * Math.PI * 2;
    this.wobbleSpeed = Math.random() * 0.03 + 0.01;
  };
  Petal.prototype.update = function() {
    this.wobble += this.wobbleSpeed;
    this.x += this.vx + Math.sin(this.wobble) * 0.5 + windStrength * 2;
    this.y += this.vy;
    this.angle += this.spin + windStrength * 0.03;
    if (this.y > H + 20) this.reset(false);
    if (this.x > W + 30) this.x = -20;
    if (this.x < -30) this.x = W + 20;
  };
  Petal.prototype.draw = function() {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    ctx.globalAlpha = this.opacity;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, this.r, this.r * 1.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.ellipse(-this.r * 0.2, -this.r * 0.3, this.r * 0.3, this.r * 0.5, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  var count = Math.min(70, Math.floor(W / 18));
  for (var i = 0; i < count; i++) petals.push(new Petal());

  // Randomize blossom positions each frame for wind effect
  var blossomRandom = 0;

  function animate() {
    ctx.clearRect(0, 0, W, H);
    updateWind();
    blossomRandom = (blossomRandom + 1) % 8;

    // Draw trees
    drawTree(0, false, 0.75, 1);
    drawTree(W, true, 0.6, 0.85);

    // Ground & grass
    drawGround();
    drawGrass();

    // Petals
    for (var i = 0; i < petals.length; i++) {
      petals[i].update();
      petals[i].draw(ctx);
    }

    requestAnimationFrame(animate);
  }
  animate();
})();
