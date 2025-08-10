document.addEventListener("DOMContentLoaded", function () {
  // Menu navigation
  const menuItems = document.querySelectorAll(".menu li");
  const taskPanels = document.querySelectorAll(".task-panel");
  const welcomeMessage = document.querySelector(".welcome-message");

  menuItems.forEach((item) => {
    item.addEventListener("click", function () {
      const task = this.getAttribute("data-task");

      // Update active menu item
      menuItems.forEach((i) => i.classList.remove("active"));
      this.classList.add("active");

      // Hide all panels and welcome message
      taskPanels.forEach((panel) => panel.classList.remove("active"));
      welcomeMessage.style.display = "none";

      // Show selected panel
      document.getElementById(`${task}-panel`).classList.add("active");
    });
  });

  // Speech to Text
  const recordBtn = document.getElementById("record-btn");
  const speechResult = document.getElementById("speech-result");

  if (recordBtn) {
    // Check browser support
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      recordBtn.disabled = true;
      speechResult.textContent =
        "Speech recognition not supported in your browser.";
      return;
    }

    const recognition = new SpeechRecognition();
    let isRecording = false;

    // Configure recognition
    recognition.continuous = false; // Stop after first result
    recognition.interimResults = false; // Only final results
    recognition.lang = navigator.language || "en-US"; // Use browser language

    recordBtn.addEventListener("click", () => {
      if (isRecording) {
        recognition.stop();
        return;
      }

      // Start new recording
      speechResult.textContent =
        "Listening... Speak now (allow microphone access)";
      recordBtn.innerHTML = '<i class="fas fa-stop"></i> Stop';
      isRecording = true;

      try {
        recognition.start();
      } catch (err) {
        speechResult.textContent = `Error: ${err.message}`;
        resetUI();
      }
    });

    // Handle results
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      speechResult.textContent = `You said: ${transcript}`;
      resetUI();
    };

    // Handle errors
    recognition.onerror = (event) => {
      const errorMap = {
        "no-speech": "No speech detected",
        "audio-capture": "Microphone not available",
        "not-allowed": "Microphone access denied",
      };
      speechResult.textContent = `Error: ${
        errorMap[event.error] || event.error
      }`;
      resetUI();
    };

    recognition.onend = () => {
      if (isRecording) {
        speechResult.textContent = "Recording stopped unexpectedly";
        resetUI();
      }
    };

    function resetUI() {
      isRecording = false;
      recordBtn.innerHTML = '<i class="fas fa-microphone"></i> Record';
    }
  }

  // Capture Photo
  const captureBtn = document.getElementById("capture-btn");
  const capturedPhoto = document.getElementById("captured-photo");

  if (captureBtn) {
    captureBtn.addEventListener("click", async function () {
      capturedPhoto.style.display = "none";
      capturedPhoto.alt = "Capturing...";

      try {
        const response = await fetch("/capture_photo", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
        });

        const data = await response.json();

        if (data.success) {
          capturedPhoto.src = data.photo_path;
          capturedPhoto.style.display = "block";
        } else {
          capturedPhoto.alt = `Error: ${data.error}`;
        }
      } catch (error) {
        capturedPhoto.alt = `Error: ${error.message}`;
      }
    });
  }

  // Record Video
const durationSlider = document.getElementById("duration");
const durationValue = document.getElementById("duration-value");
const recordVideoBtn = document.getElementById("record-video-btn");
const recordedVideo = document.getElementById("recorded-video");

let mediaRecorder;
let recordedChunks = [];

if (durationSlider) {
  durationSlider.addEventListener("input", function () {
    durationValue.textContent = this.value;
  });
}

if (recordVideoBtn) {
  recordVideoBtn.addEventListener("click", async function () {
    try {
      const duration = parseInt(durationSlider.value, 10) * 1000; // ms
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });

      recordedChunks = [];
      mediaRecorder = new MediaRecorder(stream, { mimeType: "video/webm" });

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordedChunks.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const blob = new Blob(recordedChunks, { type: "video/webm" });
        recordedVideo.src = URL.createObjectURL(blob);
        recordedVideo.style.display = "block";

        const formData = new FormData();
        formData.append("video", blob, "recorded_video.webm"); // backend will rename to mp4

        const uploadResponse = await fetch("/upload_video", {
          method: "POST",
          body: formData,
        });

        const result = await uploadResponse.json();
        if (!result.success) {
          alert("Upload failed: " + result.error);
        }
      };

      mediaRecorder.start();

      setTimeout(() => {
        mediaRecorder.stop();
        stream.getTracks().forEach(track => track.stop());
      }, duration);

    } catch (error) {
      alert("Error: " + error.message);
    }
  });
}



  // Google Search
  const searchBtn = document.getElementById("search-btn");
  const searchResults = document.getElementById("search-results");

  if (searchBtn) {
    searchBtn.addEventListener("click", async function () {
      const query = document.getElementById("search-query").value.trim();

      if (!query) {
        searchResults.textContent = "Please enter a search query";
        return;
      }

      searchResults.textContent = "Searching...";

      try {
        const formData = new FormData();
        formData.append("query", query);

        const response = await fetch("/google_search", {
          method: "POST",
          body: formData,
        });

        const data = await response.json();

        if (data.success) {
          searchResults.innerHTML = data.results
            .map(
              (result) =>
                `<p><a href="${result}" target="_blank">${result}</a></p>`
            )
            .join("");
        } else {
          searchResults.textContent = `Error: ${data.error}`;
        }
      } catch (error) {
        searchResults.textContent = `Error: ${error.message}`;
      }
    });
  }

  // Plot Route
  const plotRouteBtn = document.getElementById("plot-route-btn");
  const routeMap = document.getElementById("route-map");

  if (plotRouteBtn) {
    plotRouteBtn.addEventListener("click", async function () {
      const source = document.getElementById("source").value.trim();
      const destination = document.getElementById("destination").value.trim();

      if (!source || !destination) {
        alert("Please enter both source and destination");
        return;
      }

      routeMap.style.display = "none";

      try {
        const formData = new FormData();
        formData.append("source", source);
        formData.append("destination", destination);

        const response = await fetch("/plot_route", {
          method: "POST",
          body: formData,
        });

        const data = await response.json();

        if (data.success) {
          routeMap.src = data.map_file;
          routeMap.style.display = "block";
        } else {
          alert(`Error: ${data.error}`);
        }
      } catch (error) {
        alert(`Error: ${error.message}`);
      }
    });
  }

  // Send Email
  const sendEmailBtn = document.getElementById("send-email-btn");
  const emailResult = document.getElementById("email-result");

  if (sendEmailBtn) {
    sendEmailBtn.addEventListener("click", async function () {
      const fileInput = document.getElementById("email-file");
      const toEmail = document.getElementById("to-email").value.trim();

      if (!fileInput.files.length) {
        emailResult.textContent = "Please select a file to send";
        return;
      }

      if (!toEmail) {
        emailResult.textContent = "Please enter recipient email";
        return;
      }

      emailResult.textContent = "Sending email...";

      try {
        const formData = new FormData();
        formData.append("file", fileInput.files[0]);
        formData.append("to_email", toEmail);

        const response = await fetch("/send_email", {
          method: "POST",
          body: formData,
        });

        const data = await response.json();

        if (data.success) {
          emailResult.textContent = "✅ Email sent successfully!";
        } else {
          emailResult.textContent = `Error: ${data.error}`;
        }
      } catch (error) {
        emailResult.textContent = `Error: ${error.message}`;
      }
    });
  }

  // Ask Gemini
  const askGeminiBtn = document.getElementById("ask-gemini-btn");
  const geminiResponse = document.getElementById("gemini-response");

  if (askGeminiBtn) {
    askGeminiBtn.addEventListener("click", async function () {
      const question = document.getElementById("gemini-question").value.trim();

      if (!question) {
        geminiResponse.textContent = "Please enter a question";
        return;
      }

      geminiResponse.textContent = "Thinking...";

      try {
        const formData = new FormData();
        formData.append("question", question);

        const response = await fetch("/ask_gemini", {
          method: "POST",
          body: formData,
        });

        const data = await response.json();

        if (data.success) {
          geminiResponse.innerHTML = `<strong>🤖 Gemini says:</strong> ${data.response}`;
        } else {
          geminiResponse.textContent = `Error: ${data.error}`;
        }
      } catch (error) {
        geminiResponse.textContent = `Error: ${error.message}`;
      }
    });
  }

  // Generate Image
  const generateImageBtn = document.getElementById("generate-image-btn");
  const generatedImage = document.getElementById("generated-image");

  if (generateImageBtn) {
    generateImageBtn.addEventListener("click", async function () {
      const prompt = document.getElementById("image-prompt").value.trim();

      if (!prompt) {
        alert("Please describe the image you want to generate");
        return;
      }

      generatedImage.style.display = "none";

      try {
        const formData = new FormData();
        formData.append("prompt", prompt);

        const response = await fetch("/generate_image", {
          method: "POST",
          body: formData,
        });

        const data = await response.json();

        if (data.success) {
          generatedImage.src = data.image_path;
          generatedImage.style.display = "block";
        } else {
          alert(`Error: ${data.error}`);
        }
      } catch (error) {
        alert(`Error: ${error.message}`);
      }
    });
  }

  // Send WhatsApp
  const sendWhatsappBtn = document.getElementById("send-whatsapp-btn");
  const whatsappResult = document.getElementById("whatsapp-result");

  if (sendWhatsappBtn) {
    sendWhatsappBtn.addEventListener("click", async function () {
      const number = document.getElementById("whatsapp-number").value.trim();
      const message = document.getElementById("whatsapp-message").value.trim();

      if (!number) {
        whatsappResult.textContent = "Please enter a phone number";
        return;
      }

      if (!message) {
        whatsappResult.textContent = "Please enter a message";
        return;
      }

      whatsappResult.textContent = "Sending message...";

      try {
        const formData = new FormData();
        formData.append("number", number);
        formData.append("message", message);

        const response = await fetch("/send_whatsapp", {
          method: "POST",
          body: formData,
        });

        const data = await response.json();

        if (data.success) {
          whatsappResult.textContent = "✅ Message sent successfully!";
        } else {
          whatsappResult.textContent = `Error: ${data.error}`;
        }
      } catch (error) {
        whatsappResult.textContent = `Error: ${error.message}`;
      }
    });
  }

  // Get Weather
  const getWeatherBtn = document.getElementById("get-weather-btn");
  const weatherResult = document.getElementById("weather-result");

  if (getWeatherBtn) {
    getWeatherBtn.addEventListener("click", async function () {
      const city = document.getElementById("city-name").value.trim();

      if (!city) {
        weatherResult.textContent = "Please enter a city name";
        return;
      }

      weatherResult.textContent = "Fetching weather data...";

      try {
        const formData = new FormData();
        formData.append("city", city);

        const response = await fetch("/get_weather", {
          method: "POST",
          body: formData,
        });

        const data = await response.json();

        if (data.success) {
          const weather = data.weather;
          const weatherText = `
                        <h3>Weather in ${city}</h3>
                        <p>Temperature: ${weather.main?.temp}°C</p>
                        <p>Humidity: ${weather.main?.humidity}%</p>
                        <p>Conditions: ${weather.weather?.[0]?.description}</p>
                        <p>Wind: ${weather.wind?.speed} m/s</p>
                    `;
          weatherResult.innerHTML = weatherText;
        } else {
          weatherResult.textContent = `Error: ${data.error}`;
        }
      } catch (error) {
        weatherResult.textContent = `Error: ${error.message}`;
      }
    });
  }

  // Get Location
  const getLocationBtn = document.getElementById("get-location-btn");
  const locationResult = document.getElementById("location-result");
  const ipResult = document.getElementById("ip-result");

  if (getLocationBtn) {
    getLocationBtn.addEventListener("click", async function () {
      locationResult.textContent = "Fetching location data...";
      ipResult.textContent = "";

      try {
        const response = await fetch("/get_location", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
        });

        const data = await response.json();

        if (data.success) {
          locationResult.textContent = JSON.stringify(data.location, null, 2);
          ipResult.textContent = `Public IP: ${data.ip}`;
        } else {
          locationResult.textContent = `Error: ${data.error}`;
        }
      } catch (error) {
        locationResult.textContent = `Error: ${error.message}`;
      }
    });
  }
});
