// 3D project previews using Three.js

// Create 3D previews for projects
function createProjectPreviews() {
  createProjectPreview("project1-preview", "cube");
  createProjectPreview("project2-preview", "sphere");
  createProjectPreview("project3-preview", "torus");
}

// Create individual project preview
function createProjectPreview(elementId, shapeType) {
  const container = document.getElementById(elementId);
  if (!container) return;

  // Create scene
  const scene = new THREE.Scene();

  // Create camera
  const camera = new THREE.PerspectiveCamera(
    75,
    container.clientWidth / container.clientHeight,
    0.1,
    1000
  );
  camera.position.z = 5;

  // Create renderer
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(container.clientWidth, container.clientHeight);
  container.appendChild(renderer.domElement);

  // Create shape based on type
  let shape;
  const material = new THREE.MeshPhongMaterial({
    color: 0x00ffff,
    emissive: 0x006666,
    wireframe: true,
    specular: 0x00ffff,
    shininess: 100,
  });

  switch (shapeType) {
    case "cube":
      shape = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material);
      break;
    case "sphere":
      shape = new THREE.Mesh(new THREE.SphereGeometry(1.5, 32, 32), material);
      break;
    case "torus":
      shape = new THREE.Mesh(
        new THREE.TorusGeometry(1, 0.5, 16, 100),
        material
      );
      break;
    default:
      shape = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material);
  }

  scene.add(shape);

  // Add lights
  const light1 = new THREE.DirectionalLight(0xffffff, 1);
  light1.position.set(0, 0, 5);
  scene.add(light1);

  const light2 = new THREE.DirectionalLight(0x00ffff, 1);
  light2.position.set(5, 5, -5);
  scene.add(light2);

  // Animation function
  function animate() {
    requestAnimationFrame(animate);

    shape.rotation.x += 0.01;
    shape.rotation.y += 0.01;

    renderer.render(scene, camera);
  }

  // Handle resize
  function handleResize() {
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
  }

  window.addEventListener("resize", handleResize);

  // Start animation
  animate();
}

// Initialize when DOM is ready
document.addEventListener("DOMContentLoaded", createProjectPreviews);
