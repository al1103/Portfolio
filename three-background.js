// Three.js animated background
let scene, camera, renderer;
let geometry, material, particles;
let mouseX = 0,
  mouseY = 0;
let windowHalfX = window.innerWidth / 2;
let windowHalfY = window.innerHeight / 2;

// Initialize Three.js scene
function initThreeJS() {
  // Create scene
  scene = new THREE.Scene();

  // Create camera
  camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    1,
    3000
  );
  camera.position.z = 1000;

  // Create particles
  geometry = new THREE.BufferGeometry();
  const vertices = [];
  const sizes = [];
  const colors = [];

  // Create 3D grid of particles
  const numParticles = 1500;
  const spread = 1500;
  const color = new THREE.Color();

  for (let i = 0; i < numParticles; i++) {
    // Random position
    const x = Math.random() * spread - spread / 2;
    const y = Math.random() * spread - spread / 2;
    const z = Math.random() * spread - spread / 2;

    vertices.push(x, y, z);

    // Random size
    sizes.push(Math.random() * 5 + 3);

    // Cyan color with variation
    const shade = 0.5 + Math.random() * 0.5;
    color.setRGB(0, shade, shade);
    colors.push(color.r, color.g, color.b);
  }

  // Create buffer attributes
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(vertices, 3)
  );
  geometry.setAttribute("size", new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));

  // Create shader material
  material = new THREE.ShaderMaterial({
    uniforms: {
      pointTexture: {
        value: new THREE.TextureLoader().load(
          "https://assets.codepen.io/3/sprite.png"
        ),
      },
    },
    vertexShader: `
            attribute float size;
            attribute vec3 color;
            varying vec3 vColor;
            void main() {
                vColor = color;
                vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                gl_PointSize = size * (300.0 / -mvPosition.z);
                gl_Position = projectionMatrix * mvPosition;
            }
        `,
    fragmentShader: `
            uniform sampler2D pointTexture;
            varying vec3 vColor;
            void main() {
                gl_FragColor = vec4(vColor, 1.0) * texture2D(pointTexture, gl_PointCoord);
                if (gl_FragColor.a < 0.3) discard;
            }
        `,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    transparent: true,
  });

  // Create particle system
  particles = new THREE.Points(geometry, material);
  scene.add(particles);

  // Create renderer
  renderer = new THREE.WebGLRenderer({
    canvas: document.getElementById("background-canvas"),
    alpha: true,
  });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);

  // Add event listeners
  document.addEventListener("mousemove", onDocumentMouseMove);
  window.addEventListener("resize", onWindowResize);
}

// Handle mouse movement
function onDocumentMouseMove(event) {
  mouseX = (event.clientX - windowHalfX) * 0.05;
  mouseY = (event.clientY - windowHalfY) * 0.05;
}

// Handle window resize
function onWindowResize() {
  windowHalfX = window.innerWidth / 2;
  windowHalfY = window.innerHeight / 2;

  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);
}

// Animation loop
function animateThreeJS() {
  requestAnimationFrame(animateThreeJS);

  // Rotate particles based on mouse position
  particles.rotation.x += (mouseY * 0.0005 - particles.rotation.x) * 0.01;
  particles.rotation.y += (mouseX * 0.0005 - particles.rotation.y) * 0.01;

  // Slow constant rotation
  particles.rotation.z += 0.0005;

  // Make particles twinkle by varying their size
  const sizes = geometry.attributes.size.array;
  for (let i = 0; i < sizes.length; i++) {
    sizes[i] = 3 + Math.sin(i + Date.now() * 0.001) * 2;
  }
  geometry.attributes.size.needsUpdate = true;

  renderer.render(scene, camera);
}

// Initialize and run
document.addEventListener("DOMContentLoaded", function () {
  initThreeJS();
  animateThreeJS();
});
