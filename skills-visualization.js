document.addEventListener("DOMContentLoaded", function () {
  const container = document.getElementById("skill-orb-container");
  const rotateBtn = document.getElementById("rotate-skills");
  const expandBtn = document.getElementById("expand-skills");

  if (!container) return;

  // Define your skills with categories, names and proficiency (0-1)
  const skills = [
    { name: "JavaScript", category: "Frontend", proficiency: 0.9, icon: "JS" },
    { name: "React", category: "Frontend", proficiency: 0.85, icon: "⚛️" },
    { name: "HTML5", category: "Frontend", proficiency: 0.95, icon: "HTML" },
    { name: "CSS3", category: "Frontend", proficiency: 0.9, icon: "CSS" },
    { name: "Node.js", category: "Backend", proficiency: 0.8, icon: "Node" },
    { name: "Express", category: "Backend", proficiency: 0.8, icon: "Ex" },
    { name: "MongoDB", category: "Database", proficiency: 0.75, icon: "Mongo" },
    { name: "SQL", category: "Database", proficiency: 0.85, icon: "SQL" },
    { name: "Git", category: "Tools", proficiency: 0.9, icon: "Git" },
    { name: "Docker", category: "DevOps", proficiency: 0.7, icon: "🐳" },
    { name: "TypeScript", category: "Frontend", proficiency: 0.85, icon: "TS" },
    { name: "GraphQL", category: "API", proficiency: 0.7, icon: "GQL" },
    { name: "Redux", category: "Frontend", proficiency: 0.8, icon: "Rdx" },
    {
      name: "Flutter",
      category: "Frontend",
      proficiency: 0.7,
      icon: "Flutter",
    },
    { name: "Dart", category: "Frontend", proficiency: 0.7, icon: "Dart" },
  ];

  // Category colors
  const categoryColors = {
    Frontend: 0x61dafb, // React blue
    Backend: 0x68a063, // Node green
    Database: 0xf29111, // MongoDB orange
    DevOps: 0x2496ed, // Docker blue
    Tools: 0xf34f29, // Git red
    API: 0xe535ab, // GraphQL pink
    Testing: 0xc21325, // Jest red
  };

  // Initialize Three.js scene
  const scene = new THREE.Scene();

  // Define camera with perspective
  const camera = new THREE.PerspectiveCamera(
    75,
    container.clientWidth / container.clientHeight,
    0.1,
    1000
  );
  camera.position.z = 15;

  // Create renderer with anti-aliasing
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
  });
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.setPixelRatio(window.devicePixelRatio);
  container.appendChild(renderer.domElement);

  // Ambient light for general illumination
  const ambientLight = new THREE.AmbientLight(0x404040, 1);
  scene.add(ambientLight);

  // Directional light for shadows and highlights
  const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
  directionalLight.position.set(5, 3, 5);
  scene.add(directionalLight);

  // Create skill orbs group
  const orbsGroup = new THREE.Group();
  scene.add(orbsGroup);

  // Store all skill objects for animation
  const skillOrbs = [];
  const skillLabels = [];
  const skillConnections = [];

  // Track states
  let isRotating = true;
  let isExpanded = false;
  let targetPositions = [];
  let originalPositions = [];

  // Create skill orbs
  function createSkillOrbs() {
    // Clear existing orbs if any
    while (orbsGroup.children.length > 0) {
      orbsGroup.remove(orbsGroup.children[0]);
    }
    skillOrbs.length = 0;
    skillLabels.length = 0;
    skillConnections.length = 0;

    // Create compact or expanded layout positions
    let positions = [];

    if (isExpanded) {
      // Create organized, category-based positions
      const categories = [...new Set(skills.map((skill) => skill.category))];
      const categoryGroups = {};

      categories.forEach((category, i) => {
        const angle = (i / categories.length) * Math.PI * 2;
        const radius = 8;
        const groupX = Math.cos(angle) * radius;
        const groupZ = Math.sin(angle) * radius;

        categoryGroups[category] = {
          x: groupX,
          z: groupZ,
          count: skills.filter((s) => s.category === category).length,
        };
      });

      // Assign positions for each skill within its category group
      skills.forEach((skill, i) => {
        const categoryGroup = categoryGroups[skill.category];
        const categorySkills = skills.filter(
          (s) => s.category === skill.category
        );
        const skillIndex = categorySkills.findIndex(
          (s) => s.name === skill.name
        );

        const skillAngle = (skillIndex / categoryGroup.count) * Math.PI * 2;
        const skillRadius = 3;

        const x = categoryGroup.x + Math.cos(skillAngle) * skillRadius;
        const y = (Math.random() - 0.5) * 2; // Slight vertical variation
        const z = categoryGroup.z + Math.sin(skillAngle) * skillRadius;

        positions.push({ x, y, z });
      });
    } else {
      // Create spherical positioning for compact view
      skills.forEach((skill, i) => {
        // Fibonacci sphere algorithm for even distribution on a sphere
        const phi = Math.acos(-1 + (2 * i) / skills.length);
        const theta = Math.sqrt(skills.length * Math.PI) * phi;

        const radius = 7;
        const x = radius * Math.sin(phi) * Math.cos(theta);
        const y = radius * Math.sin(phi) * Math.sin(theta);
        const z = radius * Math.cos(phi);

        positions.push({ x, y, z });
      });
    }

    // Store positions for animations
    targetPositions = positions;

    if (originalPositions.length === 0) {
      originalPositions = JSON.parse(JSON.stringify(positions));
    }

    // Create the orbs and add to scene
    skills.forEach((skill, i) => {
      const position = positions[i];

      // Create orb geometry - size based on proficiency
      const size = 0.5 + skill.proficiency * 0.5;
      const geometry = new THREE.SphereGeometry(size, 32, 32);

      // Create material with glow effect
      const material = new THREE.MeshPhongMaterial({
        color: categoryColors[skill.category] || 0xffffff,
        transparent: true,
        opacity: 0.9,
        shininess: 100,
      });

      // Create mesh and add to group
      const orb = new THREE.Mesh(geometry, material);
      orb.position.set(position.x, position.y, position.z);
      orb.userData = {
        skill: skill,
        originalScale: size,
        pulseSpeed: 0.5 + Math.random() * 0.5,
        hovered: false,
      };

      orbsGroup.add(orb);
      skillOrbs.push(orb);

      // Create HTML label for the skill
      const labelDiv = document.createElement("div");
      labelDiv.className = "skill-label";
      labelDiv.innerHTML = `
          <div class="skill-icon">${skill.icon}</div>
          <div class="skill-name">${skill.name}</div>
          <div class="skill-meter">
            <div class="skill-fill" style="width: ${
              skill.proficiency * 100
            }%"></div>
          </div>
        `;
      labelDiv.style.display = "none";
      container.appendChild(labelDiv);
      skillLabels.push(labelDiv);

      // Create connections between orbs in the same category
      if (isExpanded) {
        skills.forEach((otherSkill, j) => {
          if (i !== j && skill.category === otherSkill.category) {
            const otherPosition = positions[j];

            // Create line geometry
            const points = [
              new THREE.Vector3(position.x, position.y, position.z),
              new THREE.Vector3(
                otherPosition.x,
                otherPosition.y,
                otherPosition.z
              ),
            ];

            const lineGeometry = new THREE.BufferGeometry().setFromPoints(
              points
            );
            const lineMaterial = new THREE.LineBasicMaterial({
              color: categoryColors[skill.category],
              transparent: true,
              opacity: 0.3,
            });

            const line = new THREE.Line(lineGeometry, lineMaterial);
            orbsGroup.add(line);
            skillConnections.push(line);
          }
        });
      }
    });
  }

  // Add raycaster for interaction
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();

  // Event listeners for mouse interaction
  container.addEventListener("mousemove", onMouseMove);
  container.addEventListener("click", onMouseClick);

  function onMouseMove(event) {
    // Calculate mouse position in normalized device coordinates
    const rect = container.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / container.clientWidth) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / container.clientHeight) * 2 + 1;

    // Update the raycaster
    raycaster.setFromCamera(mouse, camera);

    // Check for intersections
    const intersects = raycaster.intersectObjects(skillOrbs);

    // Reset all orbs
    skillOrbs.forEach((orb, i) => {
      if (orb.userData.hovered) {
        orb.userData.hovered = false;
        skillLabels[i].style.display = "none";
      }
    });

    // Handle intersection
    if (intersects.length > 0) {
      const intersectedOrb = intersects[0].object;
      const index = skillOrbs.indexOf(intersectedOrb);

      intersectedOrb.userData.hovered = true;

      // Position and show the label
      const screenPosition = getScreenPosition(
        intersectedOrb,
        camera,
        container
      );
      const label = skillLabels[index];
      label.style.left = screenPosition.x + "px";
      label.style.top = screenPosition.y + "px";
      label.style.display = "block";

      // Set cursor to pointer
      container.style.cursor = "pointer";
    } else {
      container.style.cursor = "default";
    }
  }

  function onMouseClick(event) {
    // Calculate mouse position in normalized device coordinates
    const rect = container.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / container.clientWidth) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / container.clientHeight) * 2 + 1;

    // Update the raycaster
    raycaster.setFromCamera(mouse, camera);

    // Check for intersections
    const intersects = raycaster.intersectObjects(skillOrbs);

    if (intersects.length > 0) {
      const intersectedOrb = intersects[0].object;
      const skill = intersectedOrb.userData.skill;

      // Highlight the same category
      skillOrbs.forEach((orb) => {
        if (orb.userData.skill.category === skill.category) {
          new TWEEN.Tween(orb.scale)
            .to(
              {
                x: orb.userData.originalScale * 1.5,
                y: orb.userData.originalScale * 1.5,
                z: orb.userData.originalScale * 1.5,
              },
              300
            )
            .easing(TWEEN.Easing.Elastic.Out)
            .start()
            .onComplete(() => {
              new TWEEN.Tween(orb.scale)
                .to(
                  {
                    x: orb.userData.originalScale,
                    y: orb.userData.originalScale,
                    z: orb.userData.originalScale,
                  },
                  300
                )
                .easing(TWEEN.Easing.Elastic.Out)
                .start();
            });
        }
      });
    }
  }

  // Helper function to get screen position
  function getScreenPosition(obj, camera, container) {
    const vector = new THREE.Vector3();
    vector.setFromMatrixPosition(obj.matrixWorld);
    vector.project(camera);

    const widthHalf = container.clientWidth / 2;
    const heightHalf = container.clientHeight / 2;

    return {
      x: vector.x * widthHalf + widthHalf,
      y: -(vector.y * heightHalf) + heightHalf,
    };
  }

  // Button event listeners
  rotateBtn.addEventListener("click", () => {
    isRotating = !isRotating;
    rotateBtn.textContent = isRotating ? "PAUSE ROTATION" : "ROTATE VIEW";
  });

  expandBtn.addEventListener("click", () => {
    isExpanded = !isExpanded;
    expandBtn.textContent = isExpanded ? "COLLAPSE NODES" : "EXPAND NODES";
    createSkillOrbs();
  });

  // Animation loop
  function animate() {
    requestAnimationFrame(animate);

    // Rotate the orbs group if rotation is enabled
    if (isRotating) {
      orbsGroup.rotation.y += 0.003;
    }

    // Animate orbs (pulsating effect)
    skillOrbs.forEach((orb) => {
      if (!orb.userData.hovered) {
        const time = Date.now() * 0.001;
        const pulse = Math.sin(time * orb.userData.pulseSpeed) * 0.05 + 1;
        orb.scale.set(
          orb.userData.originalScale * pulse,
          orb.userData.originalScale * pulse,
          orb.userData.originalScale * pulse
        );
      }

      // Update label positions for visible labels
      const index = skillOrbs.indexOf(orb);
      if (orb.userData.hovered) {
        const screenPosition = getScreenPosition(orb, camera, container);
        const label = skillLabels[index];
        label.style.left = screenPosition.x + "px";
        label.style.top = screenPosition.y + "px";
      }
    });

    // Update TWEEN animations
    TWEEN.update();

    // Render scene
    renderer.render(scene, camera);
  }

  // Handle window resize
  window.addEventListener("resize", () => {
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
  });

  // Initialize and start animation
  createSkillOrbs();
  animate();
});
