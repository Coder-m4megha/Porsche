import * as THREE from "three/webgpu";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader";
import { uniform, positionWorld, mix, smoothstep, vec3, floor, fract, sin, dot, mul, sub, add, pass } from "three/tsl";
import { MeshStandardNodeMaterial } from "three/webgpu";
import { dotScreen } from "three/addons/tsl/display/DotScreenNode.js";

// Scene setup
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);

// Add fog to blur distant objects (like the grid)
scene.fog = new THREE.Fog(0x000000, 5, 15);

// Camera setup
const camera = new THREE.PerspectiveCamera(
  35,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);
camera.position.set(0, 2.5, 4);

// Renderer setup
const renderer = new THREE.WebGPURenderer({
  antialias: true,
  powerPreference: "high-performance",
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
document.body.appendChild(renderer.domElement);

// Initialize renderer
async function initRenderer() {
  // Wait for WebGPU renderer to initialize
  await renderer.init();
  console.log("Renderer initialized!");
}

// Initialize the renderer
initRenderer();

// Function to update loading progress
function updateLoadingProgress() {
  const progress = ((loadingManager.hdriLoaded ? 50 : 0) + 
                   (loadingManager.modelLoaded ? 50 : 0));
  loadingManager.totalProgress = progress;
  
  const progressBar = document.getElementById('progressBar');
  const progressText = document.getElementById('progressText');
  
  if (progressBar) progressBar.style.width = progress + '%';
  if (progressText) progressText.textContent = Math.round(progress) + '%';
  
  // Check if everything is loaded
  if (loadingManager.hdriLoaded && loadingManager.modelLoaded) {
    setTimeout(() => {
      hideLoader();
    }, 500);
  }
}

// Function to hide loader and show scene
function hideLoader() {
  const loader = document.getElementById('loader');
  const canvas = document.querySelector('canvas');
  const header = document.querySelector('.header');
  const configurator = document.querySelector('.configurator');
  const instructions = document.querySelector('.instructions');
  
  // Fade out loader
  if (loader) {
    loader.classList.add('fade-out');
    setTimeout(() => {
      loader.style.display = 'none';
    }, 500);
  }
  
  // Fade in UI elements
  if (canvas) canvas.classList.add('loaded');
  if (header) header.classList.add('loaded');
  if (configurator) configurator.classList.add('loaded');
  if (instructions) instructions.classList.add('loaded');
}

// Load HDRI environment map
const rgbeLoader = new RGBELoader();
rgbeLoader.load(
  "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/brown_photostudio_02_1k.hdr",
  (texture) => {
    texture.mapping = THREE.EquirectangularReflectionMapping;
    // scene.background = texture;
    scene.environment = texture;
    
    // Mark HDRI as loaded
    loadingManager.hdriLoaded = true;
    updateLoadingProgress();
    console.log("HDRI loaded successfully!");
  },
  undefined,
  (error) => {
    console.error("Error loading HDRI:", error);
    // Still mark as loaded to not block the experience
    loadingManager.hdriLoaded = true;
    updateLoadingProgress();
  }
);

// Orbit controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 2;
controls.maxDistance = 20;
controls.enableRotate = true;
controls.minPolarAngle = Math.PI / 2.1;
controls.maxPolarAngle = Math.PI / 2.1;

// Lighting
const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
directionalLight.position.set(5, 10, 5);
directionalLight.castShadow = true;
directionalLight.shadow.camera.near = 0.1;
directionalLight.shadow.camera.far = 50;
directionalLight.shadow.camera.left = -10;
directionalLight.shadow.camera.right = 10;
directionalLight.shadow.camera.top = 10;
directionalLight.shadow.camera.bottom = -10;
directionalLight.shadow.mapSize.width = 2048;
directionalLight.shadow.mapSize.height = 2048;
scene.add(directionalLight);

// Additional fill light
const fillLight = new THREE.DirectionalLight(0x8899ff, 0.3);
fillLight.position.set(-5, 5, -5);
scene.add(fillLight);

// Create ring light setup
function createRingLight() {
  const ringGroup = new THREE.Group();
  
  // Ring light parameters
  const radius = 6;
  const lightCount = 12;
  const lightIntensity = 0.8;
  const lightColor = 0xffffff;
  
  for (let i = 0; i < lightCount; i++) {
    const angle = (i / lightCount) * Math.PI * 2;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    
    // Create point light
    const light = new THREE.PointLight(lightColor, lightIntensity, 15);
    light.position.set(x, 4, z);
    light.castShadow = false; // Disable shadows for ring lights to avoid conflicts
    
    // Create visible light source (optional glowing sphere)
    const lightGeometry = new THREE.SphereGeometry(.1, .1, .1);
    const lightMaterial = new THREE.MeshStandardMaterial({
      color: lightColor,
      emissive: lightColor,
      emissiveIntensity: 5.0,
      // metalness: 0.9,
      roughness: 0.1,
      envMapIntensity: 1.5,
      side: THREE.DoubleSide,
    });
    const lightMesh = new THREE.Mesh(lightGeometry, lightMaterial);
    lightMesh.position.copy(light.position);
    
    ringGroup.add(light);
    ringGroup.add(lightMesh);
  }
  
  return ringGroup;
}

// Add ring light to scene
const ringLight = createRingLight();
scene.add(ringLight);


// Create ring geometry for ground effect
const ringGeometry = new THREE.RingGeometry(0.9, 1, 4, 1);
const ringMaterial = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  emissive: 0xffffff,
  emissiveIntensity: 2.0,
  roughness: 0,
  metalness: 0,
  side: THREE.DoubleSide,
});
const ringMesh = new THREE.Mesh(ringGeometry, ringMaterial);
ringMesh.scale.set(2, 2, 2);
ringMesh.rotation.x = -Math.PI / 2;
ringMesh.position.y = -0.79; // Slightly above the grid
scene.add(ringMesh);


// Create grid under the car
const gridHelper = new THREE.GridHelper(20, 20, "#333", "#333");
gridHelper.position.y = -0.8;
scene.add(gridHelper);

// Contact shadow (soft shadow under the car)
function createContactShadow() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  // Create radial gradient for soft shadow
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, "rgba(0, 0, 0, 0.5)");
  gradient.addColorStop(0.5, "rgba(0, 0, 0, 0.2)");
  gradient.addColorStop(1, "rgba(0, 0, 0, 0)");

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);

  const texture = new THREE.CanvasTexture(canvas);
  return texture;
}

const contactShadowTexture = createContactShadow();
const shadowGeometry = new THREE.PlaneGeometry(4, 4);
const shadowMaterial = new THREE.MeshBasicMaterial({
  map: contactShadowTexture,
  transparent: true,
  opacity: 0.6,
  depthWrite: false,
});
const contactShadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
contactShadow.rotation.x = -Math.PI / 2;
contactShadow.position.y = -0.8; // Just above the ground
scene.add(contactShadow);

// Load the 3D model
const loader = new GLTFLoader();

// Setup Draco decoder for compressed models
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath(
  "https://www.gstatic.com/draco/versioned/decoders/1.5.6/"
);
loader.setDRACOLoader(dracoLoader);

let model;
let carBodyParts = []; // Array to store all car body parts

// Loading state
let loadingManager = {
  hdriLoaded: false,
  modelLoaded: false,
  totalProgress: 0
};

// We'll use onBeforeCompile to inject our code into MeshStandardMaterial
// This way we get full PBR lighting while adding our custom sweep effect

// Animation state for color transitions
const colorTransitions = [];
let isTransitioning = false; // Flag to track if animation is in progress

// Background color transition state
let bgTransition = {
  current: new THREE.Color(0x000000),
  target: new THREE.Color(0x000000),
  progress: 1.0
};


const postProcessing = new THREE.PostProcessing(renderer);
const scenePass = pass(scene, camera);
const scenePassColor = scenePass.getTextureNode();

const dotScreenPass = dotScreen(scenePassColor);
dotScreenPass.scale.value = 0.5;

// Function to animate color transition
function animateColorTransition() {
  let hasActiveTransitions = false;
  
  colorTransitions.forEach((transition, index) => {
    if (transition.progress < 1.0) {
      hasActiveTransitions = true;
      transition.progress += 0.005; // Slower for visible sweep effect
      if (transition.progress >= 1.0) {
        transition.progress = 1.0;
        // Update current color to target
        transition.material.userData.currentColor.copy(
          transition.material.userData.targetColor
        );
        // IMPORTANT: Update the TSL uniform node with the new current color
        if (transition.material.userData.currentColorUniform) {
          transition.material.userData.currentColorUniform.value.copy(
            transition.material.userData.targetColor
          );
        }
      }

      // Update TSL uniform nodes
      if (transition.material.userData.transitionProgressUniform) {
        transition.material.userData.transitionProgressUniform.value = transition.progress;
      }
    }
  });
  
  // Animate background color transition
  if (bgTransition.progress < 1.0) {
    hasActiveTransitions = true;
    bgTransition.progress += 0.008; // Slightly faster than car color
    
    if (bgTransition.progress >= 1.0) {
      bgTransition.progress = 1.0;
      bgTransition.current.copy(bgTransition.target);
    }
    
    // Apply eased interpolation
    const easedProgress = easeInOutCubic(bgTransition.progress);
    const currentBgColor = new THREE.Color().lerpColors(
      bgTransition.current,
      bgTransition.target,
      easedProgress
    );
    
    scene.background.copy(currentBgColor);
    scene.fog.color.copy(currentBgColor);
  }
  
  // Update global transition state
  isTransitioning = hasActiveTransitions;
}

// Easing function for smooth transitions
function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// Function to change car color with transition
function changeCarColor(color) {
  // Prevent color change if animation is in progress
  if (isTransitioning) {
    console.log("Color change blocked - animation in progress");
    return;
  }
  
  if (carBodyParts.length > 0) {
    const newColor = new THREE.Color(color);

    // Set up background color transition
    bgTransition.current.copy(scene.background);
    const bgColor = new THREE.Color(color);
    bgColor.multiplyScalar(0.15); // Make it 15% brightness for subtle effect
    bgTransition.target.copy(bgColor);
    bgTransition.progress = 0.0;

    // Clear previous transitions
    colorTransitions.length = 0;

    carBodyParts.forEach((part) => {
      // Set the target color in userData
      part.material.userData.targetColor.copy(newColor);
      
      // Update TSL uniform node
      if (part.material.userData.targetColorUniform) {
        part.material.userData.targetColorUniform.value.copy(newColor);
      }

      // Start transition animation
      colorTransitions.push({
        material: part.material,
        progress: 0.0,
      });
    });

    // Set transitioning flag
    isTransitioning = true;

    console.log(
      "Color transitioning to:",
      color,
      "- Applied to",
      carBodyParts.length,
      "parts"
    );
  } else {
    console.warn("No car body parts found yet");
  }
}

// Make it globally accessible for UI buttons
window.changeCarColor = changeCarColor;

loader.load(
  "/911-transformed.glb",
  (gltf) => {
    model = gltf.scene;

    // Traverse and find specific parts
    model.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;

        // Log all mesh names to console for debugging
        console.log("Found mesh:", child.name);

        // Find all car body parts that start with "boot"
        // You can adjust this condition based on your model's naming convention
        if (
          child.name.startsWith("boot") &&
          child.name !== "boot004_0" &&
          child.name !== "boot010_0" &&
          child.name !== "boot_0"
        ) {
          console.log("Found car body part:", child.name);

          // Calculate bounding box for Z-axis range
          child.geometry.computeBoundingBox();
          const bbox = child.geometry.boundingBox;

          // Use MeshStandardNodeMaterial with TSL for WebGPU
          const initialColor = new THREE.Color(0x000000); // Black

          // Create uniform nodes for TSL
          const currentColorUniform = uniform(new THREE.Color(0x000000));
          const targetColorUniform = uniform(new THREE.Color(0x000000));
          const transitionProgressUniform = uniform(1.0);
          const minZUniform = uniform(bbox.min.z);
          const maxZUniform = uniform(bbox.max.z);
          const timeUniform = uniform(0.0);

          // Create noise function using TSL
          const random = (st) => {
            const dotResult = dot(st, vec3(12.9898, 78.233, 0));
            return fract(mul(sin(dotResult), 43758.5453123));
          };

          const noise = (st) => {
            const i = floor(st);
            const f = fract(st);
            
            const a = random(i);
            const b = random(add(i, vec3(1.0, 0.0, 0)));
            const c = random(add(i, vec3(0.0, 1.0, 0)));
            const d = random(add(i, vec3(1.0, 1.0, 0)));
            
            const u = mul(mul(f, f), sub(3.0, mul(2.0, f)));
            
            return add(
              mix(a, b, u.x),
              add(
                mul(mul(sub(c, a), u.y), sub(1.0, u.x)),
                mul(mul(sub(d, b), u.x), u.y)
              )
            );
          };

          // Create color sweep effect using TSL
          const worldPos = positionWorld;
          
          // Calculate normalized Z position
          const normalizedZ = sub(maxZUniform, worldPos.z).div(sub(maxZUniform, minZUniform));
          
          // Add noise to sweep line
          const noiseInput = add(mul(worldPos.xz, 50.0), mul(timeUniform, 0.1));
          const noiseValue = mul(noise(vec3(noiseInput.x, noiseInput.y, 0)), 1.0);
          const noisyZ = add(normalizedZ, noiseValue);
          
          // Create sweep effect
          const sweepPosition = sub(mul(transitionProgressUniform, 3.5), 0.5);
          const sweepWidth = 0.3;
          
          // Calculate local progress with smoothstep
          const localProgress = smoothstep(sub(sweepPosition, sweepWidth), sweepPosition, noisyZ);
          
          // Create stepped effect
          const steps = 10.0;
          const steppedProgress = floor(mul(localProgress, steps)).div(steps);
         
          // Mix colors based on progress
          const sweepColor = mix(targetColorUniform, currentColorUniform, steppedProgress);
          

          // Create the material
          const material = new MeshStandardNodeMaterial({
            metalness: 1,
            roughness: 0,
            side: THREE.DoubleSide,
          });

          // Override color with sweep effect
          material.colorNode = sweepColor;

          // Store custom data for transitions
          material.userData = {
            currentColor: initialColor.clone(),
            targetColor: initialColor.clone(),
            transitionProgress: 1.0,
            minZ: bbox.min.z,
            maxZ: bbox.max.z,
            // Store uniform references for updating
            currentColorUniform,
            targetColorUniform,
            transitionProgressUniform,
            minZUniform,
            maxZUniform,
            timeUniform
          };

          child.material = material;

          // Add to the array
          carBodyParts.push(child);
        }
      }
    });

    // Center and scale the model
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());

    // Center the model
    model.position.x = -center.x;
    model.position.y = -box.min.y - 1; // Place on ground
    model.position.z = -center.z;

    model.scale.set(0.7, 0.7, 0.7);

    scene.add(model);
    
    // Mark model as loaded
    loadingManager.modelLoaded = true;
    updateLoadingProgress();
    
    console.log("Model loaded successfully!");
    console.log("Found", carBodyParts.length, "body parts to color");
    console.log("Shader-based color transitions enabled!");
  },
  (progress) => {
    const modelProgress = ((progress.loaded / progress.total) * 50);
    const totalProgress = (loadingManager.hdriLoaded ? 50 : 0) + modelProgress;
    
    const progressBar = document.getElementById('progressBar');
    const progressText = document.getElementById('progressText');
    
    if (progressBar) progressBar.style.width = totalProgress + '%';
    if (progressText) progressText.textContent = Math.round(totalProgress) + '%';
    
    console.log(
      `Loading: ${((progress.loaded / progress.total) * 100).toFixed(2)}%`
    );
  },
  (error) => {
    console.error("Error loading model:", error);
    // Still mark as loaded to not block the experience
    loadingManager.modelLoaded = true;
    updateLoadingProgress();
  }
);

// Handle window resize
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Animation loop
function animate() {
  requestAnimationFrame(animate);

  // Update controls
  controls.update();

  // Animate color transitions
  animateColorTransition();

  // Update time uniform for noise animation
  const time = performance.now() * 0.001;
  carBodyParts.forEach((part) => {
    if (part.material.userData.timeUniform) {
      part.material.userData.timeUniform.value = time;
    }
  });

  // Animate ring light rotation
  if (ringLight) {
    ringLight.rotation.y += 0.001;
  }

  // Optional: rotate model slowly
  if (model) {
    // model.rotation.y += 0.005;
  }

  renderer.render(scene, camera);
}

animate();
