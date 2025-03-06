/**
 * Cinematic Screen Transitions Manager
 */
class CinematicTransitions {
  constructor() {
    this.currentTransition = null;
    this.transitions = [
      "transition-bars",
      "transition-radial",
      "transition-matrix",
      "transition-glitch",
    ];

    this.isTransitioning = false;
    this.initEvents();
    this.initMatrixRain();
  }

  /**
   * Initialize event listeners and set up initial state
   */
  initEvents() {
    // Add initial entrance animation
    window.addEventListener("DOMContentLoaded", () => {
      this.playOpeningSequence();
    });
  }

  /**
   * Play the opening sequence transitions
   */
  playOpeningSequence() {
    const transitionSequence = [
      // Increase durations for all transitions to be more visible
      { type: "transition-glitch", duration: 5000 },
      { type: "transition-matrix", duration: 6000 },
      { type: "transition-radial", duration: 3500 },
      { type: "transition-bars", duration: 4000 },
    ];

    // Add a small initial delay to ensure everything is loaded first
    setTimeout(() => {
      let delay = 0;

      transitionSequence.forEach((transition) => {
        setTimeout(() => {
          this.playTransition(transition.type);
        }, delay);

        delay += transition.duration;
      });

      // After all transitions completed
      setTimeout(() => {
        document.querySelector(".loading").classList.add("hidden");
      }, delay);
    }, 500);
  }

  /**
   * Play a specific transition type
   * @param {string} transitionType - The CSS class of the transition
   * @param {Function} callback - Optional callback after transition
   */
  playTransition(transitionType, callback) {
    if (this.isTransitioning) return;
    this.isTransitioning = true;

    const element = document.querySelector(`.${transitionType}`);
    if (!element) return;

    this.currentTransition = transitionType;
    element.classList.add("active");
    element.classList.remove("reverse");

    // Increase durations for each transition type
    let duration = 3000; // Longer default duration (was 1500)

    if (transitionType === "transition-matrix") {
      duration = 6000; // Longer matrix effect (was 3000)
      this.startMatrixRain();
    } else if (transitionType === "transition-glitch") {
      duration = 4500; // Longer glitch effect (was 2000)
      this.startGlitchEffect();
    }

    // Make the forward animation stay longer before reversing
    setTimeout(() => {
      element.classList.remove("active");
      element.classList.add("reverse");

      setTimeout(() => {
        element.classList.remove("reverse");
        this.isTransitioning = false;
        if (callback) callback();
      }, duration * 0.8); // Longer reverse animation
    }, duration);
  }

  /**
   * Initialize Matrix rain effect
   */
  initMatrixRain() {
    const rainContainer = document.querySelector(".matrix-rain");
    if (!rainContainer) return;

    const width = window.innerWidth;
    const columnCount = Math.floor(width / 20);

    for (let i = 0; i < columnCount; i++) {
      const column = document.createElement("div");
      column.className = "matrix-column";
      column.style.left = i * 20 + "px";
      column.style.animationDuration = Math.random() * 3 + 1 + "s";
      column.style.animationDelay = Math.random() + "s";
      rainContainer.appendChild(column);
    }
  }

  /**
   * Start the Matrix rain animation
   */
  startMatrixRain() {
    const columns = document.querySelectorAll(".matrix-column");
    columns.forEach((column) => {
      column.innerHTML = "";
      const height = Math.floor(Math.random() * 25) + 10;

      for (let i = 0; i < height; i++) {
        // Random character from extended ASCII
        const char = String.fromCharCode(33 + Math.floor(Math.random() * 94));
        const span = document.createElement("span");
        span.textContent = char;
        span.style.animationDuration = Math.random() * 2 + 0.5 + "s";
        span.style.animationDelay = Math.random() * 5 + "s";
        column.appendChild(span);
      }

      column.style.animationDuration = Math.random() * 3 + 2 + "s";
      column.style.top = -100 * Math.random() + "px";
    });
  }

  /**
   * Start the glitch text effect
   */
  startGlitchEffect() {
    const glitchText = document.querySelector(".glitch-text");
    if (!glitchText) return;

    const words = ["LOADING", "SYSTEM", "PORTFOLIO", "ZILONG"];
    let counter = 0;

    const interval = setInterval(() => {
      glitchText.textContent = words[counter % words.length];
      counter++;
    }, 800); // Slower word change (was 400)

    setTimeout(() => {
      clearInterval(interval);
    }, 4000); // Longer duration (was 2000)
  }

  /**
   * Play a transition when navigating between sections
   * @param {string} targetSection - The section ID to navigate to
   */
  transitionToSection(targetSection) {
    const randomTransition =
      this.transitions[Math.floor(Math.random() * this.transitions.length)];

    this.playTransition(randomTransition, () => {
      // Scroll to the target section
      const section = document.getElementById(targetSection);
      if (section) {
        section.scrollIntoView({ behavior: "smooth" });
      }
    });
  }
}

// Initialize transitions
const cinematicTransitions = new CinematicTransitions();

// Export for other scripts to use
window.cinematicTransitions = cinematicTransitions;
