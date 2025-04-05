/**
 * Manages cinematic transitions and loading sequences
 * Optimized for better performance and smoother animations
 */
class CinematicTransitions {
  constructor() {
    this.isTransitioning = false;
    this.currentTransition = null;
    this.matrixColumns = [];
    this.matrixCharacters =
      "01アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン";
    this.init();
  }

  init() {
    // Initialize only the necessary components
    this.updateLoadingProgress(0);

    // Start the sequence with a shorter delay
    requestAnimationFrame(() => {
      this.playOpeningSequence();
    });

    // Add terminal toggle button
    const terminalToggle = document.createElement("div");
    terminalToggle.className = "terminal-toggle";
    document.body.appendChild(terminalToggle);

    // Toggle terminal visibility with improved performance
    terminalToggle.addEventListener("click", () => {
      const terminal = document.querySelector(".terminal-overlay");
      if (terminal) {
        terminal.classList.toggle("active");
        terminalToggle.classList.toggle("active");
      }
    });

    // Add earth controls with lazy loading
    this.setupEarthControls();
  }

  setupEarthControls() {
    const earthOverlay = document.querySelector(".earth-overlay");
    if (earthOverlay) {
      // Create control buttons container
      const controls = document.createElement("div");
      controls.className = "earth-controls";

      // Add zoom control
      const zoomBtn = document.createElement("div");
      zoomBtn.className = "earth-control-btn";
      zoomBtn.innerHTML = "+";
      zoomBtn.addEventListener("click", () => {
        earthOverlay.classList.toggle("expanded");
        zoomBtn.innerHTML = earthOverlay.classList.contains("expanded")
          ? "-"
          : "+";
      });

      controls.appendChild(zoomBtn);
      earthOverlay.appendChild(controls);

      // Show earth overlay after transitions
      setTimeout(() => {
        earthOverlay.classList.add("visible");
      }, 3000); // Much shorter delay for better UX
    }
  }

  /**
   * Play the opening sequence transitions with optimized timing
   */
  playOpeningSequence() {
    const transitionSequence = [
      // Use shorter durations for better UX
      { type: "transition-glitch", duration: 800 },
      { type: "transition-matrix", duration: 1500 },
      { type: "transition-radial", duration: 800 },
      { type: "transition-bars", duration: 800 },
    ];

    // Calculate total sequence duration
    let totalDuration = 0;
    transitionSequence.forEach((transition) => {
      totalDuration += transition.duration;
    });

    // Add consistent gap between transitions
    const transitionGap = 300;
    totalDuration += transitionGap * (transitionSequence.length - 1);

    // Play sequence with minimal delay
    setTimeout(() => {
      let delay = 0;
      let completedDuration = 0;

      // Schedule each transition with optimized timing
      transitionSequence.forEach((transition, index) => {
        setTimeout(() => {
          // Update glitch text content for first transition only
          if (transition.type === "transition-glitch") {
            const glitchText = document.querySelector(".glitch-text");
            if (glitchText) {
              glitchText.textContent = "INITIALIZING";
              glitchText.setAttribute("data-text", "INITIALIZING");
            }
          }

          // Play transition with optimized duration
          this.playTransition(transition.type, null, transition.duration);

          // Update progress efficiently during transition
          const startProgress = (completedDuration / totalDuration) * 100;
          const endProgress =
            ((completedDuration + transition.duration) / totalDuration) * 100;

          // Use fewer update steps for better performance
          const progressSteps = 10;
          const progressInterval = transition.duration / progressSteps;

          for (let i = 0; i <= progressSteps; i++) {
            setTimeout(() => {
              const currentProgress =
                startProgress +
                (endProgress - startProgress) * (i / progressSteps);
              this.updateLoadingProgress(currentProgress);
            }, i * progressInterval);
          }

          completedDuration +=
            transition.duration +
            (index < transitionSequence.length - 1 ? transitionGap : 0);
        }, delay);

        delay += transition.duration + transitionGap;
      });

      // After all transitions completed
      setTimeout(() => {
        // Ensure 100% is shown before hiding
        this.updateLoadingProgress(100);

        // Add small delay before hiding the overlay
        setTimeout(() => {
          document.querySelector(".loading-overlay").classList.add("hidden");
          this.playCompletionSound();
        }, 500);
      }, delay);
    }, 800); // Reduced initial delay
  }

  /**
   * Play a specific transition type with optimized animations
   */
  playTransition(transitionType, callback, customDuration) {
    if (this.isTransitioning) return;
    this.isTransitioning = true;

    const element = document.querySelector(`.${transitionType}`);
    if (!element) {
      console.error(`Element .${transitionType} not found`);
      this.isTransitioning = false;
      return;
    }

    this.currentTransition = transitionType;
    element.classList.add("active");
    element.classList.remove("reverse");

    // Use shorter durations for better performance
    let duration = customDuration || 2000;

    // Optimize special effects for each transition type
    if (transitionType === "transition-matrix") {
      // Enhanced matrix effect with better performance
      element.style.opacity = "1";
      this.startMatrixRain(true); // Optimized version

      // Fade in with optimized animation
      element.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: Math.min(duration * 0.3, 300),
        fill: "forwards",
        easing: "ease-out",
      });
    } else if (transitionType === "transition-glitch") {
      // Use GPU-accelerated properties for glitch effect
      element.style.opacity = "1";
      this.startGlitchEffect(true); // Optimized version

      // Quick flash with hardware acceleration
      element.animate(
        [
          { opacity: 0 },
          { opacity: 0.8, transform: "scale(1.02)" },
          { opacity: 0.2, transform: "scale(0.99)" },
          { opacity: 1, transform: "scale(1)" },
        ],
        {
          duration: 300,
          fill: "forwards",
          easing: "ease-out",
        }
      );
    } else if (transitionType === "transition-radial") {
      // Use simplified radial effect for better performance
      const radialCenter = document.createElement("div");
      radialCenter.className = "radial-center-glow";
      element.appendChild(radialCenter);

      setTimeout(() => {
        radialCenter.remove();
      }, duration);
    } else if (transitionType === "transition-bars") {
      // Optimize bar scanning effect
      const bars = element.querySelectorAll(".bar");
      bars.forEach((bar) => {
        const scanLine = document.createElement("div");
        scanLine.className = "bar-scan-line";
        bar.appendChild(scanLine);

        setTimeout(() => {
          scanLine.remove();
        }, duration);
      });
    }

    // Forward animation duration
    setTimeout(() => {
      element.classList.remove("active");
      element.classList.add("reverse");

      // Optimize exit animations
      if (transitionType === "transition-matrix") {
        element.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: Math.min(duration * 0.3, 300),
          fill: "forwards",
          easing: "ease-in",
        });
      } else if (transitionType === "transition-glitch") {
        element.animate(
          [
            { opacity: 1, transform: "scale(1)" },
            { opacity: 0.7, transform: "scale(1.01)" },
            { opacity: 0, transform: "scale(0.98)" },
          ],
          {
            duration: 300,
            fill: "forwards",
            easing: "ease-in",
          }
        );
      }

      // Quick cleanup after reverse animation
      setTimeout(() => {
        element.classList.remove("reverse");

        // Reset effects when done
        if (transitionType === "transition-matrix") {
          element.style.opacity = "0";
          this.stopMatrixRain();
        } else if (transitionType === "transition-glitch") {
          element.style.opacity = "0";
        }

        this.isTransitioning = false;
        if (callback) callback();
      }, Math.min(duration * 0.4, 400)); // Faster reverse cleanup
    }, duration);
  }

  /**
   * Update the loading progress bar with optimized rendering
   */
  updateLoadingProgress(percentage) {
    // Use requestAnimationFrame for smoother updates
    requestAnimationFrame(() => {
      // Ensure percentage is between 0 and 100
      percentage = Math.min(100, Math.max(0, percentage));

      // Round to integer for display
      const roundedPercentage = Math.round(percentage);

      // Update progress bar width with transform for better performance
      const progressBar = document.querySelector(".progress-bar");
      if (progressBar) {
        progressBar.style.width = `${percentage}%`;
      }

      // Update percentage text efficiently - only when changed
      const percentageElement = document.querySelector(".progress-percentage");
      if (
        percentageElement &&
        percentageElement.textContent !== `${roundedPercentage}%`
      ) {
        percentageElement.textContent = `${roundedPercentage}%`;
      }

      // Update loading text based on progress - only when text needs to change
      const loadingText = document.querySelector(".loading-text");
      if (loadingText) {
        let newText;
        if (percentage < 25) {
          newText = "INITIALIZING";
        } else if (percentage < 50) {
          newText = "LOADING SYSTEMS";
        } else if (percentage < 75) {
          newText = "CONFIGURING INTERFACE";
        } else if (percentage < 95) {
          newText = "ALMOST READY";
        } else {
          newText = "SYSTEM ONLINE";
        }

        // Only update DOM when text changes
        if (loadingText.textContent !== newText) {
          loadingText.textContent = newText;
        }
      }
    });
  }

  /**
   * Start the matrix rain effect with performance optimizations
   */
  startMatrixRain(optimized = false) {
    const matrixRain = document.querySelector(".matrix-rain");
    if (!matrixRain) return;

    // Clear existing content
    matrixRain.innerHTML = "";
    this.matrixColumns = [];

    // Use fewer columns for better performance
    const columnWidth = optimized ? 25 : 20;
    const columnCount = Math.min(
      Math.floor(window.innerWidth / columnWidth),
      50
    );

    // Create columns more efficiently
    const fragment = document.createDocumentFragment();

    for (let i = 0; i < columnCount; i++) {
      const column = document.createElement("div");
      column.className = "matrix-column";
      column.style.left = `${i * columnWidth}px`;
      column.style.animationDelay = `${Math.random() * 1}s`;
      column.style.top = `${-Math.random() * 500}px`;

      // Use fewer characters per column for better performance
      const charCount = optimized
        ? Math.floor(Math.random() * 10) + 10
        : Math.floor(Math.random() * 20) + 20;

      // Batch character creation
      const charFragment = document.createDocumentFragment();

      for (let j = 0; j < charCount; j++) {
        const span = document.createElement("span");
        span.textContent = this.getRandomMatrixChar();
        span.style.animationDelay = `${j * 0.15}s`;
        charFragment.appendChild(span);
      }

      column.appendChild(charFragment);
      fragment.appendChild(column);

      this.matrixColumns.push({
        element: column,
        speed: optimized ? Math.random() * 1.5 + 0.5 : Math.random() * 2 + 1,
      });
    }

    matrixRain.appendChild(fragment);

    // Start animation with throttling for better performance
    this.lastMatrixUpdate = 0;
    this.matrixAnimationId = requestAnimationFrame(
      this.animateMatrix.bind(this)
    );
  }

  /**
   * Animate the matrix rain with throttling for better performance
   */
  animateMatrix(timestamp) {
    // Throttle updates for better performance
    if (!this.lastMatrixUpdate || timestamp - this.lastMatrixUpdate > 16) {
      // ~60fps
      this.lastMatrixUpdate = timestamp;

      this.matrixColumns.forEach((column) => {
        const currentTop = parseFloat(column.element.style.top) || -500;
        column.element.style.top = `${currentTop + column.speed}px`;

        // Reset column when it falls out of view
        if (currentTop > window.innerHeight) {
          column.element.style.top = `${-Math.random() * 500 - 100}px`;
        }
      });
    }

    this.matrixAnimationId = requestAnimationFrame(
      this.animateMatrix.bind(this)
    );
  }

  /**
   * Stop the matrix rain animation with proper cleanup
   */
  stopMatrixRain() {
    if (this.matrixAnimationId) {
      cancelAnimationFrame(this.matrixAnimationId);
      this.matrixAnimationId = null;
    }

    // Clear columns for memory optimization
    this.matrixColumns = [];
  }

  /**
   * Get a random matrix character with caching
   */
  getRandomMatrixChar() {
    // Cache a small set of characters for better performance
    if (!this.cachedChars) {
      this.cachedChars = [];
      for (let i = 0; i < 20; i++) {
        this.cachedChars.push(
          this.matrixCharacters.charAt(
            Math.floor(Math.random() * this.matrixCharacters.length)
          )
        );
      }
    }

    return this.cachedChars[
      Math.floor(Math.random() * this.cachedChars.length)
    ];
  }

  /**
   * Start the glitch text effect with performance optimizations
   */
  startGlitchEffect(optimized = false) {
    const glitchText = document.querySelector(".glitch-text");
    if (!glitchText) return;

    // Use fewer words for optimized version
    const words = optimized
      ? ["LOADING", "SYSTEM", "ZILONG"]
      : ["LOADING", "SYSTEM", "ACCESS", "PORTFOLIO", "ZILONG"];

    let counter = 0;

    // Set initial text
    glitchText.textContent = words[0];
    glitchText.setAttribute("data-text", words[0]);

    // Use less frequent updates for better performance
    const interval = setInterval(
      () => {
        counter++;

        // Use simplified flash effect
        glitchText.animate(
          [
            { opacity: 1, filter: "brightness(1)" },
            { opacity: 0.5, filter: "brightness(1.5)" },
            { opacity: 1, filter: "brightness(1)" },
          ],
          {
            duration: 150,
            easing: "ease-out",
          }
        );

        // Change text immediately
        const newText = words[counter % words.length];
        glitchText.textContent = newText;
        glitchText.setAttribute("data-text", newText);
      },
      optimized ? 2000 : 1500
    ); // Less frequent changes for optimized version

    // Store for cleanup
    this.glitchInterval = interval;

    // Stop effect sooner for better performance
    setTimeout(
      () => {
        clearInterval(interval);
        this.glitchInterval = null;
      },
      optimized ? 6000 : 8000
    );
  }

  /**
   * Play a simple completion sound with optimized audio
   */
  playCompletionSound() {
    try {
      // Create audio context on demand
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      const audioContext = new AudioContext();

      // Simple oscillator for completion sound
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(300, audioContext.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(
        1000,
        audioContext.currentTime + 0.7
      );

      gainNode.gain.setValueAtTime(0, audioContext.currentTime);
      gainNode.gain.linearRampToValueAtTime(
        0.2,
        audioContext.currentTime + 0.1
      );
      gainNode.gain.linearRampToValueAtTime(0, audioContext.currentTime + 0.8);

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);

      oscillator.start();
      oscillator.stop(audioContext.currentTime + 0.8);
    } catch (e) {
      console.log("Audio not available or blocked");
    }
  }
}

// Initialize with requestIdleCallback for better performance
window.addEventListener("load", () => {
  if (window.requestIdleCallback) {
    requestIdleCallback(() => {
      const transitions = new CinematicTransitions();
      window.cinematicTransitions = transitions;
    });
  } else {
    setTimeout(() => {
      const transitions = new CinematicTransitions();
      window.cinematicTransitions = transitions;
    }, 10);
  }
});
