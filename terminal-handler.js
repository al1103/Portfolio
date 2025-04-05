/**
 * Terminal Interface Controller
 * Manages the terminal overlay and toggle functionality
 */
class TerminalHandler {
  constructor() {
    this.isOpen = false;
    this.initializeElements();
    this.setupEventListeners();
    this.setupResponsiveLayout();
  }

  initializeElements() {
    // Ensure terminal toggle exists
    this.terminalToggle = document.querySelector(".terminal-toggle");
    if (!this.terminalToggle) {
      this.createTerminalToggle();
    }

    // Get terminal overlay
    this.terminalOverlay = document.querySelector(".terminal-overlay");

    // Create close area for clicking outside terminal
    this.terminalCloseArea = document.createElement("div");
    this.terminalCloseArea.className = "terminal-close-area";
    document.body.appendChild(this.terminalCloseArea);

    // Get terminal close button
    this.closeButton = document.querySelector(".terminal-btn.close");
  }

  createTerminalToggle() {
    this.terminalToggle = document.createElement("div");
    this.terminalToggle.className = "terminal-toggle";
    document.body.appendChild(this.terminalToggle);
  }

  setupEventListeners() {
    // Toggle terminal open/close when toggle button is clicked
    this.terminalToggle.addEventListener("click", () => {
      this.toggleTerminal();
    });

    // Close terminal when clicking the close button
    if (this.closeButton) {
      this.closeButton.addEventListener("click", () => {
        this.closeTerminal();
      });
    }

    // Close terminal when ESC key is pressed
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.isOpen) {
        this.closeTerminal();
      }
    });

    // Terminal command input handling
    const commandInput = document.querySelector(".command-input");
    if (commandInput) {
      commandInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          this.handleCommand(e.target.value);
          e.target.value = "";
        }
      });
    }

    // Close terminal when clicking outside it
    this.terminalCloseArea.addEventListener("click", () => {
      this.closeTerminal();
    });
  }

  setupResponsiveLayout() {
    // Initialize terminal size based on screen size
    this.adjustTerminalSize();

    // Listen for window resize events
    window.addEventListener("resize", () => {
      this.adjustTerminalSize();
    });
  }

  adjustTerminalSize() {
    if (!this.terminalOverlay) return;

    // Adjust terminal dimensions for mobile screens
    if (window.innerWidth <= 768) {
      this.terminalOverlay.style.width = "90%";
      this.terminalOverlay.style.right = "5%";
      this.terminalOverlay.style.height = "250px";
      this.terminalOverlay.style.bottom = "20px";
    } else if (window.innerWidth <= 1024) {
      this.terminalOverlay.style.width = "80%";
      this.terminalOverlay.style.right = "10%";
      this.terminalOverlay.style.height = "300px";
      this.terminalOverlay.style.bottom = "25px";
    } else {
      // Reset to default for larger screens
      this.terminalOverlay.style.width = "520px";
      this.terminalOverlay.style.right = "30px";
      this.terminalOverlay.style.height = "320px";
      this.terminalOverlay.style.bottom = "30px";
    }
  }

  toggleTerminal() {
    if (this.isOpen) {
      this.closeTerminal();
    } else {
      this.openTerminal();
    }
  }

  openTerminal() {
    if (!this.terminalOverlay) return;

    this.isOpen = true;
    this.terminalOverlay.classList.add("active");
    this.terminalToggle.classList.add("active");
    document.body.classList.add("terminal-open");

    // Adjust size before showing
    this.adjustTerminalSize();

    // Focus the input after opening
    setTimeout(() => {
      const input = document.querySelector(".command-input");
      if (input) input.focus();
    }, 600);
  }

  closeTerminal() {
    if (!this.terminalOverlay) return;

    this.isOpen = false;
    this.terminalOverlay.classList.remove("active");
    document.body.classList.remove("terminal-open");

    // Restore toggle button after animation completes
    setTimeout(() => {
      this.terminalToggle.classList.remove("active");
    }, 300);
  }

  handleCommand(command) {
    if (!command) return;

    command = command.trim().toLowerCase();
    const outputElement = document.querySelector(".terminal-output");

    if (!outputElement) return;

    // Add the command to output
    const commandLine = document.createElement("div");
    commandLine.className = "line";
    commandLine.innerHTML = `<span class="prompt">guest@zilong:~$</span> ${command}`;
    outputElement.appendChild(commandLine);

    // Process command
    let responseText = "";

    switch (command) {
      case "help":
        responseText =
          "$ Available commands:<br>" +
          '$ - <span class="highlight">about</span>: Display information about me<br>' +
          '$ - <span class="highlight">skills</span>: List technical skills<br>' +
          '$ - <span class="highlight">projects</span>: View my project portfolio<br>' +
          '$ - <span class="highlight">contact</span>: Show contact information<br>' +
          '$ - <span class="highlight">clear</span>: Clear terminal screen<br>' +
          '$ - <span class="highlight">exit</span>: Close terminal';
        break;

      case "about":
        responseText =
          "$ Zilong - Future Tech Developer<br>" +
          "$ Specializing in next-generation interfaces and cutting-edge technology.<br>" +
          "$ Location: Global<br>" +
          "$ Mission: Creating tomorrow's digital experiences today.";
        break;

      case "skills":
        responseText =
          "$ Technical Expertise:<br>" +
          '$ - <span class="success">Advanced</span>: Flutter, Dart, UI/UX Design<br>' +
          '$ - <span class="success">Proficient</span>: JavaScript, React, Three.js<br>' +
          '$ - <span class="success">Experienced</span>: Node.js, Python, Firebase<br>' +
          '$ - <span class="success">Familiar</span>: AR/VR, WebGL, TensorFlow';
        break;

      case "projects":
        responseText =
          "$ Notable Projects:<br>" +
          '$ - <span class="highlight">NeuroSync</span>: Brain-computer interface prototype<br>' +
          '$ - <span class="highlight">HoloViz</span>: Holographic data visualization<br>' +
          '$ - <span class="highlight">QuantumFlutter</span>: Next-gen mobile app framework<br>' +
          '$ Type "open projects" to view project gallery';
        break;

      case "contact":
        responseText =
          "$ Contact Information:<br>" +
          '$ - <span class="highlight">Email</span>: zilong@example.com<br>' +
          '$ - <span class="highlight">LinkedIn</span>: linkedin.com/in/zilong<br>' +
          '$ - <span class="highlight">GitHub</span>: github.com/zilong-dev';
        break;

      case "clear":
        outputElement.innerHTML = "";
        return;

      case "exit":
        this.closeTerminal();
        return;

      default:
        responseText = `$ <span class="error">Command not recognized: ${command}</span><br>$ Type "help" for available commands`;
    }

    // Create response element with mobile-friendly font size
    const responseLine = document.createElement("div");
    responseLine.className = "line";

    // Add mobile class if on small screen
    if (window.innerWidth <= 768) {
      responseLine.classList.add("mobile-line");
    }

    responseLine.innerHTML = responseText;

    // Add with slight delay for effect
    setTimeout(() => {
      outputElement.appendChild(responseLine);
      // Scroll to bottom
      outputElement.scrollTop = outputElement.scrollHeight;
    }, 300);

    // Scroll to bottom
    outputElement.scrollTop = outputElement.scrollHeight;
  }
}

// Initialize terminal handler when document is loaded
document.addEventListener("DOMContentLoaded", () => {
  const terminal = new TerminalHandler();
  window.terminalHandler = terminal;

  // Add mobile-specific classes to terminal elements
  if (window.innerWidth <= 768) {
    const terminalOutput = document.querySelector(".terminal-output");
    if (terminalOutput) terminalOutput.classList.add("mobile-output");

    const terminalTitle = document.querySelector(".terminal-title");
    if (terminalTitle) terminalTitle.classList.add("mobile-title");

    const commandInput = document.querySelector(".command-input");
    if (commandInput) commandInput.classList.add("mobile-input");
  }
});
