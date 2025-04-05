document.addEventListener("DOMContentLoaded", function () {
  const modelContainer = document.getElementById("holographic-model");
  const spaceGame = document.getElementById("space-game");
  const exitGameBtn = document.getElementById("exit-game");
  const gameCanvas = document.getElementById("game-canvas");
  const scoreDisplay = document.getElementById("game-score-value");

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
      map: textureLoader.load("./assets/images/earth_clouds.png"),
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
    let isActive = true;

    // Event listeners for mouse interaction
    modelContainer.addEventListener("mousedown", (e) => {
      isDragging = true;
      previousMousePosition = {
        x: e.clientX,
        y: e.clientY,
      };
    });

    document.addEventListener("mousemove", (e) => {
      if (isDragging && isActive) {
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

    // Add double-click event to launch the game
    modelContainer.addEventListener("dblclick", () => {
      launchSpaceGame();
    });

    // Exit game event listener
    exitGameBtn.addEventListener("click", () => {
      exitSpaceGame();
    });

    // Animation
    function animate() {
      if (!isActive) return;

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

    // Space Game implementation with lives system
    let gameCtx, gameLoop, player, asteroids, lasers, score, lives;

    function initGame() {
      gameCanvas.width = spaceGame.clientWidth;
      gameCanvas.height = spaceGame.clientHeight;
      gameCtx = gameCanvas.getContext("2d");

      // Initialize game state
      score = 0;
      lives = 3; // Player gets 3 lives
      scoreDisplay.textContent = score;

      // Create lives display if it doesn't exist
      if (!document.getElementById("game-lives")) {
        const livesDisplay = document.createElement("div");
        livesDisplay.id = "game-lives";
        livesDisplay.className = "game-lives";
        document.querySelector(".game-overlay").appendChild(livesDisplay);
      }

      // Create mobile controls if they don't exist
      if (!document.getElementById("mobile-controls")) {
        createMobileControls();
      }

      updateLivesDisplay();

      player = {
        x: gameCanvas.width / 2 - 15,
        y: gameCanvas.height - 50,
        width: 30,
        height: 30,
        speed: 5,
        moving: {
          left: false,
          right: false,
          up: false,
          down: false,
        },
        shooting: false,
        beamActive: false,
        cooldown: 0,
        invulnerable: false,
        invulnerableTime: 0,
      };

      asteroids = [];
      lasers = [];

      // Clear any existing event listeners
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);

      // Add keyboard controls
      window.addEventListener("keydown", handleKeyDown);
      window.addEventListener("keyup", handleKeyUp);

      // Add touch controls
      setupTouchControls();

      // Start game loop
      if (gameLoop) clearInterval(gameLoop);
      gameLoop = setInterval(updateGame, 16);
    }

    function createMobileControls() {
      const mobileControls = document.createElement("div");
      mobileControls.id = "mobile-controls";
      mobileControls.className = "mobile-controls";

      // D-pad for movement
      const dpad = document.createElement("div");
      dpad.className = "dpad";

      const upBtn = document.createElement("button");
      upBtn.id = "up-btn";
      upBtn.className = "control-btn up-btn";
      upBtn.innerHTML = "↑";

      const leftBtn = document.createElement("button");
      leftBtn.id = "left-btn";
      leftBtn.className = "control-btn left-btn";
      leftBtn.innerHTML = "←";

      const rightBtn = document.createElement("button");
      rightBtn.id = "right-btn";
      rightBtn.className = "control-btn right-btn";
      rightBtn.innerHTML = "→";

      const downBtn = document.createElement("button");
      downBtn.id = "down-btn";
      downBtn.className = "control-btn down-btn";
      downBtn.innerHTML = "↓";

      dpad.appendChild(upBtn);
      dpad.appendChild(leftBtn);
      dpad.appendChild(rightBtn);
      dpad.appendChild(downBtn);

      // Shoot button
      const shootBtn = document.createElement("button");
      shootBtn.id = "shoot-btn";
      shootBtn.className = "control-btn shoot-btn";
      shootBtn.innerHTML = "FIRE";

      mobileControls.appendChild(dpad);
      mobileControls.appendChild(shootBtn);

      spaceGame.appendChild(mobileControls);
    }

    function setupTouchControls() {
      // Get all the mobile control buttons
      const upBtn = document.getElementById("up-btn");
      const downBtn = document.getElementById("down-btn");
      const leftBtn = document.getElementById("left-btn");
      const rightBtn = document.getElementById("right-btn");
      const shootBtn = document.getElementById("shoot-btn");

      // Movement buttons - touchstart
      upBtn.addEventListener("touchstart", (e) => {
        e.preventDefault();
        player.moving.up = true;
      });

      downBtn.addEventListener("touchstart", (e) => {
        e.preventDefault();
        player.moving.down = true;
      });

      leftBtn.addEventListener("touchstart", (e) => {
        e.preventDefault();
        player.moving.left = true;
      });

      rightBtn.addEventListener("touchstart", (e) => {
        e.preventDefault();
        player.moving.right = true;
      });

      shootBtn.addEventListener("touchstart", (e) => {
        e.preventDefault();
        player.shooting = true;
      });

      // Movement buttons - touchend
      upBtn.addEventListener("touchend", () => {
        player.moving.up = false;
      });

      downBtn.addEventListener("touchend", () => {
        player.moving.down = false;
      });

      leftBtn.addEventListener("touchend", () => {
        player.moving.left = false;
      });

      rightBtn.addEventListener("touchend", () => {
        player.moving.right = false;
      });

      shootBtn.addEventListener("touchend", () => {
        player.shooting = false;
      });

      // Also stop movement when touch moves outside the button
      upBtn.addEventListener("touchcancel", () => {
        player.moving.up = false;
      });

      downBtn.addEventListener("touchcancel", () => {
        player.moving.down = false;
      });

      leftBtn.addEventListener("touchcancel", () => {
        player.moving.left = false;
      });

      rightBtn.addEventListener("touchcancel", () => {
        player.moving.right = false;
      });

      shootBtn.addEventListener("touchcancel", () => {
        player.shooting = false;
      });
    }

    // Add touch event for launching the game
    function addTouchGameLaunch() {
      modelContainer.addEventListener("touchend", (e) => {
        // Check if it's a double tap (implement with a timer)
        const now = new Date().getTime();
        const timeSince = now - (modelContainer.lastTouch || 0);

        if (timeSince < 300 && timeSince > 0) {
          // Double tap detected
          e.preventDefault();
          launchSpaceGame();
        }

        modelContainer.lastTouch = now;
      });
    }

    // Add this line to your initialization code
    function launchSpaceGame() {
      isActive = false;
      modelContainer.style.display = "none";
      spaceGame.classList.remove("hidden");

      // Show mobile controls on touch devices
      if ("ontouchstart" in window) {
        document.getElementById("mobile-controls").style.display = "flex";
      }

      initGame();
    }

    // Update exitSpaceGame to clean up touch events
    function exitSpaceGame() {
      isActive = true;
      clearInterval(gameLoop);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      spaceGame.classList.add("hidden");
      modelContainer.style.display = "block";

      // Hide mobile controls
      if (document.getElementById("mobile-controls")) {
        document.getElementById("mobile-controls").style.display = "none";
      }

      animate(); // Resume Earth animation
    }

    // Update the lives display
    function updateLivesDisplay() {
      const livesDisplay = document.getElementById("game-lives");
      if (livesDisplay) {
        livesDisplay.innerHTML = "";
        // Create ship icons for each life
        for (let i = 0; i < lives; i++) {
          const lifeIcon = document.createElement("div");
          lifeIcon.className = "life-icon";
          livesDisplay.appendChild(lifeIcon);
        }
      }
    }

    function updateGame() {
      // Update player position based on movement state
      if (player.moving.left) player.x = Math.max(0, player.x - player.speed);
      if (player.moving.right)
        player.x = Math.min(
          gameCanvas.width - player.width,
          player.x + player.speed
        );
      if (player.moving.up) player.y = Math.max(0, player.y - player.speed);
      if (player.moving.down)
        player.y = Math.min(
          gameCanvas.height - player.height,
          player.y + player.speed
        );

      // Handle beam weapon instead of lasers
      player.beamActive = player.shooting;

      // Update invulnerability timer
      if (player.invulnerable) {
        player.invulnerableTime--;
        if (player.invulnerableTime <= 0) {
          player.invulnerable = false;
        }
      }

      // Generate random asteroids
      if (Math.random() < 0.02) {
        asteroids.push({
          x: Math.random() * (gameCanvas.width - 30),
          y: -30,
          width: 20 + Math.random() * 20,
          height: 20 + Math.random() * 20,
          speed: 1 + Math.random() * 3,
          health: 100, // Add health to asteroids
        });
      }

      // Update asteroid positions
      for (let i = 0; i < asteroids.length; i++) {
        asteroids[i].y += asteroids[i].speed;

        // Check for collisions with player
        if (!player.invulnerable && checkCollision(player, asteroids[i])) {
          // Player hit by asteroid
          asteroids.splice(i, 1);
          i--;

          lives--; // Lose a life
          updateLivesDisplay();

          if (lives <= 0) {
            // Game over - no more lives
            gameOver();
            return;
          } else {
            // Player still has lives left - make temporarily invulnerable
            player.invulnerable = true;
            player.invulnerableTime = 90; // About 1.5 seconds of invulnerability
          }

          continue;
        }

        // Check for beam hits if beam is active
        if (player.beamActive) {
          const beamX = player.x + player.width / 2;
          if (
            asteroids[i] &&
            Math.abs(beamX - (asteroids[i].x + asteroids[i].width / 2)) <
              asteroids[i].width / 2
          ) {
            // Beam is hitting the asteroid
            asteroids[i].health -= 5; // Reduce health

            // Add points continuously while beam is hitting asteroid
            score += 1;
            scoreDisplay.textContent = score;

            // Remove asteroid if health depleted
            if (asteroids[i].health <= 0) {
              asteroids.splice(i, 1);
              i--;
              score += 20; // Bonus for destroying
              scoreDisplay.textContent = score;
              continue;
            }
          }
        }

        // Remove asteroids that go off-screen
        if (asteroids[i] && asteroids[i].y > gameCanvas.height) {
          asteroids.splice(i, 1);
          i--;
        }
      }

      // Draw everything
      drawGame();
    }

    function drawGame() {
      // Clear canvas
      gameCtx.fillStyle = "rgba(0, 0, 0, 0.8)";
      gameCtx.fillRect(0, 0, gameCanvas.width, gameCanvas.height);

      // Draw stars
      gameCtx.fillStyle = "white";
      for (let i = 0; i < 100; i++) {
        gameCtx.beginPath();
        gameCtx.arc(
          Math.random() * gameCanvas.width,
          Math.random() * gameCanvas.height,
          Math.random() * 1.5,
          0,
          Math.PI * 2
        );
        gameCtx.fill();
      }

      // Draw player (spaceship)
      if (!player.invulnerable || Math.floor(Date.now() / 100) % 2 === 0) {
        // Create flashing effect when invulnerable
        gameCtx.fillStyle = "#00e5ff";
        gameCtx.beginPath();
        gameCtx.moveTo(player.x + player.width / 2, player.y);
        gameCtx.lineTo(player.x, player.y + player.height);
        gameCtx.lineTo(player.x + player.width, player.y + player.height);
        gameCtx.closePath();
        gameCtx.fill();

        // Draw engine glow
        gameCtx.fillStyle = "rgba(255, 100, 0, 0.8)";
        gameCtx.beginPath();
        gameCtx.moveTo(
          player.x + player.width / 2 - 5,
          player.y + player.height
        );
        gameCtx.lineTo(
          player.x + player.width / 2,
          player.y + player.height + 10
        );
        gameCtx.lineTo(
          player.x + player.width / 2 + 5,
          player.y + player.height
        );
        gameCtx.closePath();
        gameCtx.fill();
      }

      // Draw beam weapon if active
      if (player.beamActive) {
        const beamGradient = gameCtx.createLinearGradient(
          player.x + player.width / 2,
          player.y,
          player.x + player.width / 2,
          0
        );
        beamGradient.addColorStop(0, "rgba(0, 255, 255, 0.9)");
        beamGradient.addColorStop(1, "rgba(0, 255, 255, 0.1)");

        gameCtx.fillStyle = beamGradient;
        gameCtx.fillRect(player.x + player.width / 2 - 2, 0, 4, player.y);

        // Add beam effects
        gameCtx.strokeStyle = "#00ffff";
        gameCtx.lineWidth = 1;
        gameCtx.beginPath();
        gameCtx.moveTo(player.x + player.width / 2 - 4, player.y);
        gameCtx.lineTo(player.x + player.width / 2 - 6, 0);
        gameCtx.stroke();

        gameCtx.beginPath();
        gameCtx.moveTo(player.x + player.width / 2 + 4, player.y);
        gameCtx.lineTo(player.x + player.width / 2 + 6, 0);
        gameCtx.stroke();
      }

      // Draw asteroids with health indicators
      asteroids.forEach((asteroid) => {
        // Asteroid color based on health
        const healthPercent = asteroid.health / 100;
        const r = Math.floor(170 + (1 - healthPercent) * 85);
        const g = Math.floor(170 * healthPercent);
        const b = Math.floor(170 * healthPercent);

        gameCtx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        gameCtx.beginPath();
        gameCtx.arc(
          asteroid.x + asteroid.width / 2,
          asteroid.y + asteroid.height / 2,
          asteroid.width / 2,
          0,
          Math.PI * 2
        );
        gameCtx.fill();

        // Add some crater details
        gameCtx.fillStyle = `rgb(${r - 30}, ${g - 30}, ${b - 30})`;
        for (let i = 0; i < 3; i++) {
          gameCtx.beginPath();
          gameCtx.arc(
            asteroid.x + Math.random() * asteroid.width,
            asteroid.y + Math.random() * asteroid.height,
            asteroid.width / 8,
            0,
            Math.PI * 2
          );
          gameCtx.fill();
        }

        // Health bar
        if (asteroid.health < 100) {
          const barWidth = asteroid.width;
          const barHeight = 4;
          const barX = asteroid.x;
          const barY = asteroid.y - 10;

          // Background
          gameCtx.fillStyle = "rgba(0, 0, 0, 0.5)";
          gameCtx.fillRect(barX, barY, barWidth, barHeight);

          // Health
          gameCtx.fillStyle = `rgb(${
            255 - Math.floor(255 * healthPercent)
          }, ${Math.floor(255 * healthPercent)}, 0)`;
          gameCtx.fillRect(barX, barY, barWidth * healthPercent, barHeight);
        }
      });
    }

    // Game over function
    function gameOver() {
      clearInterval(gameLoop);

      // Draw game over screen
      gameCtx.fillStyle = "rgba(0, 0, 0, 0.8)";
      gameCtx.fillRect(0, 0, gameCanvas.width, gameCanvas.height);

      gameCtx.font = "bold 48px 'Orbitron', sans-serif";
      gameCtx.fillStyle = "#FF0000";
      gameCtx.textAlign = "center";
      gameCtx.fillText(
        "GAME OVER",
        gameCanvas.width / 2,
        gameCanvas.height / 2 - 50
      );

      gameCtx.font = "24px 'Orbitron', sans-serif";
      gameCtx.fillStyle = "#00e5ff";
      gameCtx.fillText(
        `FINAL SCORE: ${score}`,
        gameCanvas.width / 2,
        gameCanvas.height / 2
      );

      gameCtx.font = "18px 'Orbitron', sans-serif";
      gameCtx.fillStyle = "#FFFFFF";
      gameCtx.fillText(
        "Press ESC to return",
        gameCanvas.width / 2,
        gameCanvas.height / 2 + 50
      );

      // Automatically exit after 5 seconds
      setTimeout(() => {
        exitSpaceGame();
      }, 5000);
    }

    function checkCollision(obj1, obj2) {
      return (
        obj1.x < obj2.x + obj2.width &&
        obj1.x + obj1.width > obj2.x &&
        obj1.y < obj2.y + obj2.height &&
        obj1.y + obj2.height > obj2.y
      );
    }

    function handleKeyDown(e) {
      // Check if the game is active
      if (!spaceGame || spaceGame.classList.contains("hidden")) return;

      switch (e.key) {
        case "ArrowLeft":
        case "a":
        case "A":
          player.moving.left = true;
          break;
        case "ArrowRight":
        case "d":
        case "D":
          player.moving.right = true;
          break;
        case "ArrowUp":
        case "w":
        case "W":
          player.moving.up = true;
          break;
        case "ArrowDown":
        case "s":
        case "S":
          player.moving.down = true;
          break;
        case " ":
          player.shooting = true;
          break;
        case "Escape":
          exitSpaceGame();
          break;
      }

      // Prevent default action for arrow keys to avoid page scrolling
      if (
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(e.key)
      ) {
        e.preventDefault();
      }
    }

    function handleKeyUp(e) {
      switch (e.key) {
        case "ArrowLeft":
        case "a":
        case "A":
          player.moving.left = false;
          break;
        case "ArrowRight":
        case "d":
        case "D":
          player.moving.right = false;
          break;
        case "ArrowUp":
        case "w":
        case "W":
          player.moving.up = false;
          break;
        case "ArrowDown":
        case "s":
        case "S":
          player.moving.down = false;
          break;
        case " ":
          player.shooting = false;
          break;
      }

      // Also prevent default for key up events
      if (
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(e.key)
      ) {
        e.preventDefault();
      }
    }

    function launchSpaceGame() {
      isActive = false;
      modelContainer.style.display = "none";
      spaceGame.classList.remove("hidden");

      // Show mobile controls on touch devices
      if ("ontouchstart" in window) {
        document.getElementById("mobile-controls").style.display = "flex";
      }

      initGame();
    }

    function exitSpaceGame() {
      isActive = true;
      clearInterval(gameLoop);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      spaceGame.classList.add("hidden");
      modelContainer.style.display = "block";

      // Hide mobile controls
      if (document.getElementById("mobile-controls")) {
        document.getElementById("mobile-controls").style.display = "none";
      }

      animate(); // Resume Earth animation
    }

    // Handle window resize
    window.addEventListener("resize", function () {
      camera.aspect = modelContainer.clientWidth / modelContainer.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(modelContainer.clientWidth, modelContainer.clientHeight);

      if (gameCanvas) {
        gameCanvas.width = spaceGame.clientWidth;
        gameCanvas.height = spaceGame.clientHeight;
      }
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
