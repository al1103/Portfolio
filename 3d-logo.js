/**
 * 3D Animated Logo for Portfolio
 */
class AnimatedLogo {
  constructor() {
    this.container = document.getElementById("animated-logo-container");
    if (!this.container) return;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      75,
      this.container.clientWidth / this.container.clientHeight,
      0.1,
      1000
    );
    this.camera.position.z = 30;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
    });
    this.renderer.setSize(
      this.container.clientWidth,
      this.container.clientHeight
    );
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.container.appendChild(this.renderer.domElement);

    // Add lighting
    this.setupLighting();

    // Create text
    this.createText();

    // Add particles
    this.createParticles();

    // Setup event listeners
    window.addEventListener("resize", this.onResize.bind(this));
    document.addEventListener("mousemove", this.onMouseMove.bind(this));

    // Mouse position for interactive effects
    this.mouse = new THREE.Vector2(0, 0);

    // Start animation
    this.animate();
  }

  setupLighting() {
    // Add ambient light
    const ambientLight = new THREE.AmbientLight(0x333333);
    this.scene.add(ambientLight);

    // Add directional light from front
    const frontLight = new THREE.DirectionalLight(0x00ffff, 1);
    frontLight.position.set(0, 0, 10);
    this.scene.add(frontLight);

    // Add directional light from back for rim lighting
    const backLight = new THREE.DirectionalLight(0xff4500, 0.8);
    backLight.position.set(0, 0, -10);
    this.scene.add(backLight);

    // Add point lights for dynamic effects
    this.pointLights = [];
    const colors = [0x00ffff, 0xff4500, 0x00ff00, 0xffffff];

    for (let i = 0; i < 4; i++) {
      const light = new THREE.PointLight(colors[i], 1, 50);
      const angle = (i / 4) * Math.PI * 2;
      light.position.set(Math.cos(angle) * 20, Math.sin(angle) * 20, 10);
      this.scene.add(light);
      this.pointLights.push({
        light: light,
        initialPos: light.position.clone(),
        angle: 0,
      });
    }
  }

  createText() {
    const loader = new THREE.FontLoader();

    // Use a callback approach for font loading
    loader.load(
      "https://threejs.org/examples/fonts/helvetiker_bold.typeface.json",
      (font) => {
        // Create name text
        const textGeometry = new THREE.TextGeometry("ZILONG", {
          font: font,
          size: 7,
          height: 2,
          curveSegments: 12,
          bevelEnabled: true,
          bevelThickness: 0.3,
          bevelSize: 0.2,
          bevelSegments: 5,
        });

        // Center the text
        textGeometry.computeBoundingBox();
        textGeometry.center();

        // Create material with custom shader
        const textMaterial = new THREE.MeshPhongMaterial({
          color: 0xffffff,
          specular: 0x00ffff,
          shininess: 100,
          transparent: true,
          opacity: 0.9,
        });

        this.textMesh = new THREE.Mesh(textGeometry, textMaterial);
        this.scene.add(this.textMesh);

        // Create wireframe overlay
        const wireframeGeometry = new THREE.WireframeGeometry(textGeometry);
        const wireframeMaterial = new THREE.LineBasicMaterial({
          color: 0x00ffff,
          transparent: true,
          opacity: 0.5,
        });

        this.wireframe = new THREE.LineSegments(
          wireframeGeometry,
          wireframeMaterial
        );
        this.scene.add(this.wireframe);
      }
    );
  }

  createParticles() {
    const particleGeometry = new THREE.BufferGeometry();
    const particleCount = 1000;

    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const sizes = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      // Position
      const i3 = i * 3;
      positions[i3] = (Math.random() - 0.5) * 100;
      positions[i3 + 1] = (Math.random() - 0.5) * 100;
      positions[i3 + 2] = (Math.random() - 0.5) * 100;

      // Color
      const color = new THREE.Color();
      color.setHSL(Math.random(), 0.7, 0.7);
      colors[i3] = color.r;
      colors[i3 + 1] = color.g;
      colors[i3 + 2] = color.b;

      // Size
      sizes[i] = Math.random() * 2;
    }

    particleGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3)
    );
    particleGeometry.setAttribute(
      "color",
      new THREE.BufferAttribute(colors, 3)
    );
    particleGeometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));

    const particleMaterial = new THREE.PointsMaterial({
      size: 0.5,
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
    });

    this.particles = new THREE.Points(particleGeometry, particleMaterial);
    this.scene.add(this.particles);
  }

  onResize() {
    if (!this.container) return;

    this.camera.aspect =
      this.container.clientWidth / this.container.clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(
      this.container.clientWidth,
      this.container.clientHeight
    );
  }

  onMouseMove(event) {
    // Calculate mouse position in normalized device coordinates
    // (-1 to +1) for both components
    this.mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    this.mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
  }

  animate() {
    requestAnimationFrame(this.animate.bind(this));

    // Rotate text meshes
    if (this.textMesh) {
      this.textMesh.rotation.y += 0.005;
      this.textMesh.rotation.x = Math.sin(Date.now() * 0.001) * 0.2;

      this.wireframe.rotation.copy(this.textMesh.rotation);

      // Apply mouse-based movement
      this.textMesh.position.x +=
        (this.mouse.x * 5 - this.textMesh.position.x) * 0.05;
      this.textMesh.position.y +=
        (this.mouse.y * 5 - this.textMesh.position.y) * 0.05;

      this.wireframe.position.copy(this.textMesh.position);
    }

    // Animate particles
    if (this.particles) {
      this.particles.rotation.y += 0.001;

      // Update particle sizes based on distance to center
      const sizes = this.particles.geometry.attributes.size;
      const positions = this.particles.geometry.attributes.position;
      const count = positions.count;

      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        const x = positions.array[i3];
        const y = positions.array[i3 + 1];
        const z = positions.array[i3 + 2];

        const distance = Math.sqrt(x * x + y * y + z * z);
        const size = Math.max(0.1, 2 * (1 - distance / 100));
        sizes.array[i] = size + Math.sin(Date.now() * 0.001 + i) * 0.2;
      }

      sizes.needsUpdate = true;
    }

    // Animate point lights
    for (let i = 0; i < this.pointLights.length; i++) {
      const pointLight = this.pointLights[i];
      pointLight.angle += 0.01;

      const radius = 20 + Math.sin(Date.now() * 0.0005) * 5;

      pointLight.light.position.x = Math.cos(pointLight.angle) * radius;
      pointLight.light.position.y = Math.sin(pointLight.angle) * radius;

      // Make light intensity pulse
      pointLight.light.intensity = 0.7 + Math.sin(Date.now() * 0.001 + i) * 0.3;
    }

    this.renderer.render(this.scene, this.camera);
  }
}

// Initialize when document is loaded
document.addEventListener("DOMContentLoaded", () => {
  // Create animated logo
  const animatedLogo = new AnimatedLogo();
});
