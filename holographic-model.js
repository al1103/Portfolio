document.addEventListener("DOMContentLoaded", function () {
  const modelContainer = document.getElementById("holographic-model");

  if (!modelContainer) return;

  // Create Earth model if THREE.js is available
  if (typeof THREE !== "undefined") {
    // Scene setup
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      75,
      modelContainer.clientWidth / modelContainer.clientHeight,
      0.1,
      1000
    );

    // Renderer
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(modelContainer.clientWidth, modelContainer.clientHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    modelContainer.appendChild(renderer.domElement);

    // Earth globe
    const earthGeometry = new THREE.SphereGeometry(1.5, 32, 32);

    // Load Earth texture
    const textureLoader = new THREE.TextureLoader();
    const earthMaterial = new THREE.MeshPhongMaterial({
      map: textureLoader.load(
        "https://threejs.org/examples/textures/planets/earth_atmos_2048.jpg"
      ),
      bumpMap: textureLoader.load(
        "https://threejs.org/examples/textures/planets/earth_normal_2048.jpg"
      ),
      bumpScale: 0.05,
      specularMap: textureLoader.load(
        "https://threejs.org/examples/textures/planets/earth_specular_2048.jpg"
      ),
      specular: new THREE.Color("grey"),
      shininess: 10,
    });

    const earth = new THREE.Mesh(earthGeometry, earthMaterial);
    scene.add(earth);

    // Add atmosphere glow effect
    const atmosphereGeometry = new THREE.SphereGeometry(1.52, 32, 32);
    const atmosphereMaterial = new THREE.MeshPhongMaterial({
      map: textureLoader.load(
        "https://threejs.org/examples/textures/planets/earth_clouds_1024.jpg"
      ),
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
    });
    const atmosphere = new THREE.Mesh(atmosphereGeometry, atmosphereMaterial);
    scene.add(atmosphere);

    // Add stars background
    const starsGeometry = new THREE.BufferGeometry();
    const starCount = 1000;

    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount * 3; i += 3) {
      // Create positions for stars
      const radius = 50 + Math.random() * 50;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;

      positions[i] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i + 1] = radius * Math.sin(phi) * Math.sin(theta);
      positions[i + 2] = radius * Math.cos(phi);
    }

    starsGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3)
    );

    const starsMaterial = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.1,
    });

    const stars = new THREE.Points(starsGeometry, starsMaterial);
    scene.add(stars);

    // Create a group for all rotating elements
    const earthGroup = new THREE.Group();
    scene.add(earthGroup);
    earthGroup.add(earth);
    earthGroup.add(atmosphere);

    // Add a blue equator ring
    const equatorGeometry = new THREE.TorusGeometry(1.55, 0.02, 16, 100);
    const equatorMaterial = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.7,
    });
    const equator = new THREE.Mesh(equatorGeometry, equatorMaterial);
    equator.rotation.x = Math.PI / 2;
    scene.add(equator);

    // Add additional orbital rings with different angles
    const createOrbitRing = (radius, color, opacity, rotationX, rotationY) => {
      const ringGeometry = new THREE.TorusGeometry(radius, 0.015, 16, 100);
      const ringMaterial = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: opacity,
      });
      const ring = new THREE.Mesh(ringGeometry, ringMaterial);
      ring.rotation.x = rotationX;
      ring.rotation.y = rotationY;
      scene.add(ring);
      return ring;
    };

    // Create multiple rings
    const ring1 = createOrbitRing(1.7, 0x4287f5, 0.5, Math.PI / 4, 0);
    const ring2 = createOrbitRing(1.9, 0x42f5a7, 0.4, Math.PI / 6, Math.PI / 4);
    const ring3 = createOrbitRing(2.1, 0xf542f2, 0.3, Math.PI / 3, Math.PI / 3);

    // Create a group for all rings
    const ringGroup = new THREE.Group();
    scene.add(ringGroup);
    ringGroup.add(equator);
    ringGroup.add(ring1);
    ringGroup.add(ring2);
    ringGroup.add(ring3);

    // Add marker points around the globe
    const markerCount = 12;
    const markers = [];

    // Create a group for all markers
    const markerGroup = new THREE.Group();
    scene.add(markerGroup);

    for (let i = 0; i < markerCount; i++) {
      // Create evenly spaced points in a spherical arrangement
      const phi = Math.acos(-1 + (2 * i) / markerCount);
      const theta = Math.sqrt(markerCount * Math.PI) * phi;

      // Calculate position on a sphere larger than Earth
      const radius = 1.75 + (i % 3) * 0.2; // Vary distance from Earth
      const x = radius * Math.sin(phi) * Math.cos(theta);
      const y = radius * Math.sin(phi) * Math.sin(theta);
      const z = radius * Math.cos(phi);

      // Create glowing marker
      const markerGeometry = new THREE.SphereGeometry(
        0.03 + Math.random() * 0.02,
        8,
        8
      );
      const markerMaterial = new THREE.MeshBasicMaterial({
        color: new THREE.Color(
          0.5 + Math.random() * 0.5,
          0.8 + Math.random() * 0.2,
          0.8 + Math.random() * 0.2
        ),
        transparent: true,
        opacity: 0.7,
      });

      const marker = new THREE.Mesh(markerGeometry, markerMaterial);
      marker.position.set(x, y, z);
      marker.userData = {
        originalY: y,
        originalScale: marker.scale.x,
        pulsateSpeed: 0.01 + Math.random() * 0.02,
        floatSpeed: 0.005 + Math.random() * 0.01,
        timeOffset: Math.random() * Math.PI * 2,
      };

      markerGroup.add(marker);
      markers.push(marker);
    }

    // Add lights
    const ambientLight = new THREE.AmbientLight(0x404040);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
    directionalLight.position.set(5, 3, 5);
    scene.add(directionalLight);

    // Position camera
    camera.position.z = 5;

    // Add mouse movement for interactive rotation
    let isDragging = false;
    let previousMousePosition = {
      x: 0,
      y: 0,
    };

    // Variables for automatic rotation
    let autoRotate = true;
    let autoRotateSpeed = 0.005;

    // Event listeners for mouse interaction
    modelContainer.addEventListener("mousedown", (e) => {
      isDragging = true;
      previousMousePosition = {
        x: e.clientX,
        y: e.clientY,
      };
    });

    document.addEventListener("mousemove", (e) => {
      if (isDragging) {
        const deltaMove = {
          x: e.clientX - previousMousePosition.x,
          y: e.clientY - previousMousePosition.y,
        };

        // Disable auto-rotation when user interacts
        autoRotate = false;

        // Rotate the earth based on mouse movement
        earthGroup.rotation.y += deltaMove.x * 0.005;
        earthGroup.rotation.x += deltaMove.y * 0.005;

        previousMousePosition = {
          x: e.clientX,
          y: e.clientY,
        };
      }
    });

    document.addEventListener("mouseup", () => {
      isDragging = false;
      // Resume auto-rotation after a short delay
      setTimeout(() => {
        autoRotate = true;
      }, 3000);
    });

    // Animation
    function animate() {
      requestAnimationFrame(animate);

      // Auto-rotate the Earth if not being dragged
      if (autoRotate) {
        earthGroup.rotation.y += autoRotateSpeed;
      }

      // Always rotate the Earth about its own axis
      earth.rotation.y += 0.005;
      atmosphere.rotation.y += 0.0055;

      // Rotate the ring group as a whole
      ringGroup.rotation.y += 0.002;
      ringGroup.rotation.z += 0.001;

      // Additional individual ring rotations for more complex motion
      equator.rotation.z += 0.003;
      ring1.rotation.z -= 0.002;
      ring2.rotation.z += 0.001;
      ring3.rotation.z -= 0.0015;

      // Rotate marker group at a different speed
      markerGroup.rotation.y -= 0.001;
      markerGroup.rotation.x += 0.0005;

      // Animate the markers
      const time = Date.now() * 0.001;
      markers.forEach((marker) => {
        // Pulsating effect
        const scale =
          marker.userData.originalScale +
          Math.sin(
            time * marker.userData.pulsateSpeed + marker.userData.timeOffset
          ) *
            0.1;
        marker.scale.set(scale, scale, scale);

        // Floating effect
        marker.position.y =
          marker.userData.originalY +
          Math.sin(
            time * marker.userData.floatSpeed + marker.userData.timeOffset
          ) *
            0.1;
      });

      renderer.render(scene, camera);
    }

    // Handle window resize
    window.addEventListener("resize", function () {
      camera.aspect = modelContainer.clientWidth / modelContainer.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(modelContainer.clientWidth, modelContainer.clientHeight);
    });

    // Start animation
    animate();
  } else {
    // Fallback if THREE.js isn't available
    const fallbackElement = document.createElement("div");
    fallbackElement.className = "holographic-fallback";
    fallbackElement.innerHTML = `
                  <div class="pulse-circle"></div>
                  <div class="pulse-circle delay-1"></div>
                  <div class="pulse-circle delay-2"></div>
                `;
    modelContainer.appendChild(fallbackElement);
  }
});
