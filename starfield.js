/**
 * Interactive Starfield Background
 */
class StarfieldBackground {
  constructor(options = {}) {
    this.options = {
      starCount: 800,
      starColor: "#00ffff",
      speed: 0.5,
      depth: 1000,
      ...options,
    };

    this.stars = [];
    this.canvas = document.createElement("canvas");
    this.canvas.classList.add("starfield-background");
    this.ctx = this.canvas.getContext("2d");
    document.body.insertBefore(this.canvas, document.body.firstChild);

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = this.width;
    this.canvas.height = this.height;

    this.centerX = this.width / 2;
    this.centerY = this.height / 2;

    // Mouse position for interaction
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseActive = false;

    this.initialize();
    this.setupEventListeners();
    this.animate();
  }

  initialize() {
    for (let i = 0; i < this.options.starCount; i++) {
      this.stars.push({
        x: Math.random() * this.width * 2 - this.width,
        y: Math.random() * this.height * 2 - this.height,
        z: Math.random() * this.options.depth,
        prevZ: 0,
      });
    }
  }

  setupEventListeners() {
    window.addEventListener("resize", () => {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.canvas.width = this.width;
      this.canvas.height = this.height;
      this.centerX = this.width / 2;
      this.centerY = this.height / 2;
    });

    window.addEventListener("mousemove", (e) => {
      this.mouseX = (e.clientX / this.width) * 2 - 1;
      this.mouseY = (e.clientY / this.height) * 2 - 1;
      this.mouseActive = true;
    });

    window.addEventListener("mouseout", () => {
      this.mouseActive = false;
    });
  }

  drawStar(star) {
    const { x, y, z } = star;

    // Calculate star position based on Z depth
    const scaleFactor = this.options.depth / (this.options.depth - z);
    const screenX = this.centerX + x * scaleFactor;
    const screenY = this.centerY + y * scaleFactor;

    // Calculate star size based on Z position
    const size = Math.max(0.5, (1 - z / this.options.depth) * 2);

    // Calculate star opacity based on Z position
    const opacity = Math.max(0.2, 1 - z / this.options.depth);

    // Draw star
    this.ctx.beginPath();
    this.ctx.arc(screenX, screenY, size, 0, Math.PI * 2);
    this.ctx.fillStyle = `rgba(0, 255, 255, ${opacity})`;
    this.ctx.fill();
  }

  moveStars() {
    const speed =
      this.options.speed *
      (this.mouseActive ? 1 + Math.hypot(this.mouseX, this.mouseY) * 0.5 : 1);
    const mouseInfluenceX = this.mouseActive ? this.mouseX * 0.3 : 0;
    const mouseInfluenceY = this.mouseActive ? this.mouseY * 0.3 : 0;

    this.stars.forEach((star) => {
      // Store previous Z for smooth transitions
      star.prevZ = star.z;

      // Move star closer (z gets smaller)
      star.z -= speed;

      // If star is too close, reset it to the back
      if (star.z <= 0) {
        star.z = this.options.depth;
        star.x = Math.random() * this.width * 2 - this.width;
        star.y = Math.random() * this.height * 2 - this.height;
        star.prevZ = star.z;
      }

      // Add mouse influence to star movement
      star.x += mouseInfluenceX;
      star.y += mouseInfluenceY;
    });
  }

  animate() {
    // Clear canvas with slight fade effect
    this.ctx.fillStyle = "rgba(26, 26, 26, 0.2)";
    this.ctx.fillRect(0, 0, this.width, this.height);

    // Move and draw stars
    this.moveStars();
    this.stars.forEach((star) => this.drawStar(star));

    // Continue animation
    requestAnimationFrame(this.animate.bind(this));
  }
}

// Initialize when document is loaded
document.addEventListener("DOMContentLoaded", () => {
  const starfield = new StarfieldBackground();
});
