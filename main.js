// Chuyển hướng khi mở DevTools
(function () {
  // Kiểm tra và chuyển hướng khi DevTools mở
  function checkDevTools() {
    const threshold = 160;
    const widthThreshold = window.outerWidth - window.innerWidth > threshold;
    const heightThreshold = window.outerHeight - window.innerHeight > threshold;
    if (widthThreshold || heightThreshold) {
      redirect();
    }
  }

  // Hàm chuyển hướng
  function redirect() {
    window.location.href = "https://www.facebook.com";
  }

  // Kiểm tra DevTools thường xuyên
  // setInterval(checkDevTools, 1000);

  // // Vô hiệu hóa phím tắt
  // window.addEventListener(
  //   "keydown",
  //   function (e) {
  //     // Chặn tất cả các phím tắt sử dụng Ctrl
  //     if (e.ctrlKey) {
  //       e.preventDefault();
  //       redirect();
  //       return false;
  //     }

  //     // Chặn các phím tắt cụ thể
  //     if (e.keyCode == 123) {
  //       // F12
  //       redirect();
  //       return false;
  //     }
  //     if (e.shiftKey && e.keyCode == "I".charCodeAt(0)) {
  //       // Shift+I
  //       redirect();
  //       return false;
  //     }
  //     if (e.shiftKey && e.keyCode == "C".charCodeAt(0)) {
  //       // Shift+C
  //       redirect();
  //       return false;
  //     }
  //     if (e.shiftKey && e.keyCode == "J".charCodeAt(0)) {
  //       // Shift+J
  //       redirect();
  //       return false;
  //     }
  //   },
  //   true
  // );

  // // Vô hiệu hóa chuột phải
  // document.addEventListener("contextmenu", function (e) {
  //   e.preventDefault();
  //   redirect();
  // });

  // // Thêm sự kiện resize để kiểm tra khi cửa sổ thay đổi kích thước
  // window.addEventListener("resize", checkDevTools);

  // // Add these enhanced visual effects at the end of the self-executing function
  // window.addEventListener("load", () => {
  //   // Create background particles
  //   createParticles();

  //   // Initialize smooth scroll effects
  //   initializeSmoothScroll();

  //   // Add 3D tilt effect to skill cards
  //   addTiltEffectToElements(".skill");

  //   // Initialize typing animation
  //   initializeTypingAnimation();

  //   // Start the clock
  //   startClock();

  //   // Initialize skill progress animation
  //   initializeSkillProgress();

  //   // Add scroll reveal animations
  //   initScrollReveal();

  //   // Hide loading screen after everything is initialized
  //   setTimeout(() => {
  //     document.querySelector(".loading").classList.add("hidden");
  //   }, 1500);
  // });

  // Create animated background particles
  function createParticles() {
    const particlesContainer = document.querySelector(".particles");
    if (!particlesContainer) return;

    // Clear existing particles
    particlesContainer.innerHTML = "";

    // Create new particles with varied sizes, colors and animations
    for (let i = 0; i < 50; i++) {
      const particle = document.createElement("div");
      particle.className = "particle";

      // Random position
      const posX = Math.random() * 100;
      const posY = Math.random() * 100;

      // Random size between 3px and 12px
      const size = Math.random() * 9 + 3;

      // Random animation delay and duration
      const delay = Math.random() * 5;
      const duration = Math.random() * 10 + 10;

      // Random opacity
      const opacity = Math.random() * 0.5 + 0.1;

      // Random color shade of cyan
      const colorValue = Math.floor(Math.random() * 100 + 155);

      particle.style.cssText = `
                left: ${posX}%;
                top: ${posY}%;
                width: ${size}px;
                height: ${size}px;
                opacity: ${opacity};
                background-color: rgba(0, ${colorValue}, ${colorValue}, ${opacity});
                animation: float ${duration}s infinite ease-in-out ${delay}s;
            `;

      particlesContainer.appendChild(particle);
    }
  }

  // Enhance scroll animations
  function initializeSmoothScroll() {
    const sections = document.querySelectorAll(".section");

    // Add intersection observer for scroll animations
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("active", "animate-in");
          } else {
            entry.target.classList.remove("active");
          }
        });
      },
      { threshold: 0.2 }
    );

    // Observe all sections
    sections.forEach((section) => {
      observer.observe(section);
    });
  }

  // Add tilt effect to elements
  function addTiltEffectToElements(selector) {
    const elements = document.querySelectorAll(selector);

    elements.forEach((element) => {
      element.addEventListener("mousemove", (e) => {
        const rect = element.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;

        // Calculate tilt amount based on mouse position
        const tiltX = (centerY - y) / 10;
        const tiltY = (x - centerX) / 10;

        // Apply transform with smooth transition
        element.style.transform = `perspective(1000px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) scale3d(1.05, 1.05, 1.05)`;
        element.style.boxShadow = `0 10px 20px rgba(0, 255, 255, 0.2)`;
      });

      element.addEventListener("mouseleave", () => {
        element.style.transform =
          "perspective(1000px) rotateX(0) rotateY(0) scale3d(1, 1, 1)";
        element.style.boxShadow = "none";
      });
    });
  }

  // Initialize typing animation
  function initializeTypingAnimation() {
    const textElement = document.querySelector(".typing-effect");
    if (!textElement) return;

    const text = textElement.textContent;
    textElement.textContent = "";

    let i = 0;
    const typeInterval = setInterval(() => {
      if (i < text.length) {
        textElement.textContent += text.charAt(i);
        i++;
      } else {
        clearInterval(typeInterval);
        setTimeout(() => {
          textElement.classList.add("cursor-blink");
        }, 500);
      }
    }, 100);
  }

  // Start clock with pulse effect
  function startClock() {
    const clockElement = document.getElementById("clock");
    if (!clockElement) return;

    function updateClock() {
      const now = new Date();
      const hours = String(now.getHours()).padStart(2, "0");
      const minutes = String(now.getMinutes()).padStart(2, "0");
      const seconds = String(now.getSeconds()).padStart(2, "0");

      clockElement.innerHTML = `${hours}<span class="blink">:</span>${minutes}<span class="blink">:</span>${seconds}`;

      // Add pulse animation on seconds change
      clockElement.classList.add("pulse");
      setTimeout(() => clockElement.classList.remove("pulse"), 500);
    }

    updateClock();
    setInterval(updateClock, 1000);
  }

  // Initialize skill progress animation
  function initializeSkillProgress() {
    // Add progress bars for skills
    const skills = [
      { name: "Dart", level: "90%" },
      { name: "Flutter", level: "85%" },
      { name: "Nodejs", level: "75%" },
      { name: "ReactJs", level: "80%" },
      { name: "Photoshop", level: "70%" },
      { name: "C,C++", level: "65%" },
    ];

    // Update or create skill elements with progress bars
    skills.forEach((skill) => {
      const skillElement = document.querySelector(
        `.skill:contains('${skill.name}')`
      );
      if (skillElement) {
        // Check if progress bar already exists
        let progressBar = skillElement.querySelector(".skill-progress");
        if (!progressBar) {
          // Create progress bar structure
          progress;
        }
      }
    });
  }

  // Add scroll reveal animations
  function initScrollReveal() {
    const revealElements = document.querySelectorAll(".reveal");

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
          } else {
            entry.target.classList.remove("visible");
          }
        });
      },
      { threshold: 0.1 }
    );

    revealElements.forEach((element) => {
      observer.observe(element);
    });
  }
})();

// Add section transition navigation
// document.addEventListener("DOMContentLoaded", function () {
//   // Get all navigation links
//   const navLinks = document.querySelectorAll("nav a");

//   navLinks.forEach((link) => {
//     link.addEventListener("click", function (e) {
//       e.preventDefault();

//       // Get the target section from href (e.g., #projects)
//       const targetSection = this.getAttribute("href").replace("#", "");

//       // Use the cinematic transition
//       if (window.cinematicTransitions) {
//         window.cinematicTransitions.transitionToSection(targetSection);
//       }
//     });
//   });

//   // Optional: Add section IDs to your sections if they don't have them
//   const sections = document.querySelectorAll(".section");
//   sections.forEach((section, index) => {
//     if (!section.id) {
//       const className = section.classList[1];
//       if (className) {
//         section.id = className;
//       } else {
//         section.id = "section-" + index;
//       }
//     }
//   });
// });
// Mobile menu toggle functionality
const mobileMenuToggle = document.querySelector(".mobile-menu-toggle");
const navMenu = document.querySelector(".nav-menu");

if (mobileMenuToggle) {
  mobileMenuToggle.addEventListener("click", () => {
    mobileMenuToggle.classList.toggle("active");
    navMenu.classList.toggle("active");
    document.body.classList.toggle("menu-open");
  });

  // Close menu when clicking on a nav link
  const navLinks = document.querySelectorAll(".nav-link");
  navLinks.forEach((link) => {
    link.addEventListener("click", () => {
      mobileMenuToggle.classList.remove("active");
      navMenu.classList.remove("active");
      document.body.classList.remove("menu-open");
    });
  });
}
