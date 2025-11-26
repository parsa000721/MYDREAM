
import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ArchElement, ElementType } from '../types';
import { Video, StopCircle, Play, Pause, Sun, Moon, Zap, MousePointer2 } from 'lucide-react';

interface Viewport3DProps {
  elements: ArchElement[];
}

const Viewport3D: React.FC<Viewport3DProps> = ({ elements }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const raycasterRef = useRef(new THREE.Raycaster());
  const mouseRef = useRef(new THREE.Vector2());
  
  // Interaction State
  const [hoverLabel, setHoverLabel] = useState<{ text: string; x: number; y: number } | null>(null);
  const [showLightingControls, setShowLightingControls] = useState(false);
  const [lightSettings, setLightSettings] = useState({
      ambientIntensity: 0.6,
      dirIntensity: 1.2,
      dirX: 200,
      dirY: 500,
      dirZ: 300,
      preset: 'day'
  });

  // Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isAutoRotating, setIsAutoRotating] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  // Setup Scene
  useEffect(() => {
    if (!containerRef.current) return;

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#121212'); // Dark elegant background
    scene.fog = new THREE.FogExp2('#121212', 0.001);
    sceneRef.current = scene;

    // Camera
    const camera = new THREE.PerspectiveCamera(50, containerRef.current.clientWidth / containerRef.current.clientHeight, 1, 5000);
    camera.position.set(600, 500, 600);
    cameraRef.current = camera;

    // Renderer (preserveDrawingBuffer required for screenshots/recording)
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(containerRef.current.clientWidth, containerRef.current.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    containerRef.current.innerHTML = '';
    containerRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance = 50;
    controls.maxDistance = 3000;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controlsRef.current = controls;

    // Lights
    const ambientLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.6);
    ambientLight.name = 'ambient';
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.name = 'directional';
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 2000;
    dirLight.shadow.bias = -0.0005; // Fix shadow acne
    const d = 1000;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    scene.add(dirLight);

    // Mouse Move Listener for Raycasting
    const onMouseMove = (event: MouseEvent) => {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        mouseRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        mouseRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        
        checkIntersection(event.clientX, event.clientY);
    };
    
    // Intersection Logic
    const checkIntersection = (clientX: number, clientY: number) => {
        if (!sceneRef.current || !cameraRef.current) return;
        
        raycasterRef.current.setFromCamera(mouseRef.current, cameraRef.current);
        const intersects = raycasterRef.current.intersectObjects(sceneRef.current.children, true);
        
        // Filter out non-element meshes like grid
        const hit = intersects.find(i => i.object.userData && i.object.userData.label);
        
        if (hit) {
            setHoverLabel({
                text: hit.object.userData.label,
                x: clientX,
                y: clientY
            });
            document.body.style.cursor = 'pointer';
        } else {
            setHoverLabel(null);
            document.body.style.cursor = 'default';
        }
    };

    containerRef.current.addEventListener('mousemove', onMouseMove);

    // Animation Loop
    const animate = () => {
      requestAnimationFrame(animate);
      if (controlsRef.current) {
        if (isAutoRotating) {
            controlsRef.current.autoRotate = true;
            controlsRef.current.autoRotateSpeed = 2.0;
        } else {
            controlsRef.current.autoRotate = false;
        }
        controlsRef.current.update();
      }
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
        if (!containerRef.current || !camera || !renderer) return;
        camera.aspect = containerRef.current.clientWidth / containerRef.current.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(containerRef.current.clientWidth, containerRef.current.clientHeight);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (containerRef.current) containerRef.current.removeEventListener('mousemove', onMouseMove);
      renderer.dispose();
      if (containerRef.current) containerRef.current.innerHTML = '';
    };
  }, []);

  // Sync Lights with State
  useEffect(() => {
      if (!sceneRef.current) return;
      
      const ambient = sceneRef.current.getObjectByName('ambient') as THREE.HemisphereLight;
      const directional = sceneRef.current.getObjectByName('directional') as THREE.DirectionalLight;
      
      if (ambient) ambient.intensity = lightSettings.ambientIntensity;
      if (directional) {
          directional.intensity = lightSettings.dirIntensity;
          directional.position.set(lightSettings.dirX, lightSettings.dirY, lightSettings.dirZ);
          
          if (lightSettings.preset === 'night') {
              directional.color.setHex(0xaaccff); // Moonish
              ambient.groundColor.setHex(0x000022);
              sceneRef.current.background = new THREE.Color('#050510');
              sceneRef.current.fog = new THREE.FogExp2('#050510', 0.002);
          } else {
              directional.color.setHex(0xffffff);
              ambient.groundColor.setHex(0x444444);
              sceneRef.current.background = new THREE.Color('#121212');
              sceneRef.current.fog = new THREE.FogExp2('#121212', 0.001);
          }
      }

  }, [lightSettings]);

  // Update Geometry
  useEffect(() => {
    if (!sceneRef.current) return;
    const scene = sceneRef.current;

    // Clear meshes
    const objectsToRemove: THREE.Object3D[] = [];
    scene.traverse((child) => {
        if ((child as THREE.Mesh).isMesh && child.name !== 'ground') {
             objectsToRemove.push(child);
        }
        if (child.type === 'Group') objectsToRemove.push(child);
    });
    objectsToRemove.forEach(obj => scene.remove(obj));

    // Ground Grid
    const oldGrid = scene.getObjectByName('grid');
    if (oldGrid) scene.remove(oldGrid);
    const oldPlane = scene.getObjectByName('ground');
    if (oldPlane) scene.remove(oldPlane);

    const gridHelper = new THREE.GridHelper(5000, 250, 0x444444, 0x222222);
    gridHelper.name = 'grid';
    gridHelper.position.y = 0.1;
    scene.add(gridHelper);

    const planeGeo = new THREE.PlaneGeometry(5000, 5000);
    const planeMat = new THREE.MeshStandardMaterial({ 
        color: 0x1a1a1a, 
        roughness: 0.8, 
        metalness: 0.2 
    });
    const plane = new THREE.Mesh(planeGeo, planeMat);
    plane.rotation.x = -Math.PI / 2;
    plane.receiveShadow = true;
    plane.name = 'ground';
    scene.add(plane);

    // Materials
    const wallMat = new THREE.MeshPhysicalMaterial({ 
        color: 0xffffff, roughness: 0.8, metalness: 0.1, clearcoat: 0.1 
    });
    const glassMat = new THREE.MeshPhysicalMaterial({ 
        color: 0xaaccff, roughness: 0, metalness: 0.1, transmission: 0.9, transparent: true, opacity: 0.6 
    });
    const frameMat = new THREE.MeshStandardMaterial({ 
        color: 0x3e2723, roughness: 0.8 
    });

    elements.forEach(el => {
        if (!el.width) return;
        
        const label = el.properties.label || el.properties.text || el.type;

        if (el.type === ElementType.WALL) {
            const height = el.properties.verticalHeight || 300;
            const thickness = el.height || 10;
            const length = el.width;
            
            const color = new THREE.Color(el.properties.color || '#e5e5e5');
            const thisMat = wallMat.clone();
            thisMat.color = color;

            const geometry = new THREE.BoxGeometry(length, height, thickness);
            geometry.translate(length / 2, height / 2, 0);
            
            const mesh = new THREE.Mesh(geometry, thisMat);
            mesh.position.set(el.x, 0, el.y);
            mesh.rotation.y = el.rotation * (Math.PI / 180);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.userData = { label };
            scene.add(mesh);
        }
        else if (el.type === ElementType.DOOR) {
            const height = el.properties.verticalHeight || 210;
            const width = el.width;
            const thickness = el.height || 10;
            const group = new THREE.Group();
            
            const leftFrame = new THREE.Mesh(new THREE.BoxGeometry(4, height, thickness + 2), frameMat);
            leftFrame.position.set(2, height/2, 0);
            const rightFrame = new THREE.Mesh(new THREE.BoxGeometry(4, height, thickness + 2), frameMat);
            rightFrame.position.set(width-2, height/2, 0);
            const topFrame = new THREE.Mesh(new THREE.BoxGeometry(width, 4, thickness + 2), frameMat);
            topFrame.position.set(width/2, height-2, 0);

            const panelMat = new THREE.MeshStandardMaterial({ color: 0xd4a373 });
            const panel = new THREE.Mesh(new THREE.BoxGeometry(width - 8, height - 4, 4), panelMat);
            panel.position.set(width/2, height/2, 0);
            
            group.add(leftFrame, rightFrame, topFrame, panel);
            group.position.set(el.x, 0, el.y);
            group.rotation.y = el.rotation * (Math.PI / 180);
            group.traverse(c => { c.castShadow = true; c.receiveShadow = true; c.userData = { label: 'Door' }; });
            scene.add(group);
        }
        else if (el.type === ElementType.WINDOW) {
            const height = el.properties.verticalHeight || 120;
            const width = el.width;
            const sill = el.properties.sillHeight || 90;
            
            const group = new THREE.Group();
            const glass = new THREE.Mesh(new THREE.BoxGeometry(width - 4, height - 4, 2), glassMat);
            glass.position.set(width/2, sill + height/2, 0);
            
            const top = new THREE.Mesh(new THREE.BoxGeometry(width, 4, 10), frameMat);
            top.position.set(width/2, sill + height - 2, 0);
            const bottom = new THREE.Mesh(new THREE.BoxGeometry(width, 4, 10), frameMat);
            bottom.position.set(width/2, sill + 2, 0);
            const left = new THREE.Mesh(new THREE.BoxGeometry(4, height, 10), frameMat);
            left.position.set(2, sill + height/2, 0);
            const right = new THREE.Mesh(new THREE.BoxGeometry(4, height, 10), frameMat);
            right.position.set(width-2, sill + height/2, 0);

            group.add(glass, top, bottom, left, right);
            group.position.set(el.x, 0, el.y);
            group.rotation.y = el.rotation * (Math.PI / 180);
            group.traverse(c => { if(c !== glass) c.castShadow = true; c.receiveShadow = true; c.userData = { label: 'Window' }; });
            scene.add(group);
        }
        else if (el.type === ElementType.OBJECT) {
            const height = el.properties.verticalHeight || 100;
            const width = el.width;
            const elevation = el.properties.elevation || 0;
            const color = new THREE.Color(el.properties.color || '#cccccc');
            const objMat = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });

            let mesh;
            if (el.properties.shape === 'circle') {
                if (el.properties.subtype === 'plant') {
                    const group = new THREE.Group();
                    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(width/8, width/6, height/3), new THREE.MeshStandardMaterial({color: 0x5d4037, roughness: 0.9}));
                    trunk.position.y = height/6;
                    trunk.castShadow = true;
                    
                    const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(width/2, 1), new THREE.MeshStandardMaterial({color: 0x22c55e, flatShading: true, roughness: 0.8}));
                    leaves.position.y = height/2 + height/5;
                    leaves.castShadow = true;
                    
                    group.add(trunk, leaves);
                    mesh = group;
                } else {
                    mesh = new THREE.Mesh(new THREE.CylinderGeometry(width/2, width/2, height, 32), objMat);
                    mesh.position.y = height/2;
                    mesh.castShadow = true;
                    mesh.receiveShadow = true;
                }
            } else {
                mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, el.height || width), objMat);
                mesh.position.y = height/2;
                mesh.castShadow = true;
                mesh.receiveShadow = true;
            }
            
            const wrapper = new THREE.Group();
            wrapper.add(mesh);
            wrapper.position.set(el.x, elevation, el.y);
            wrapper.rotation.y = el.rotation * (Math.PI / 180);
            wrapper.traverse(c => c.userData = { label });
            scene.add(wrapper);
        }
    });

  }, [elements]);

  // Video Recording Logic
  const startRecording = () => {
    if (!rendererRef.current) return;
    const canvas = rendererRef.current.domElement;
    
    // Capture stream (30FPS)
    const stream = canvas.captureStream(30);
    const mediaRecorder = new MediaRecorder(stream, { mimeType: 'video/webm; codecs=vp9' });
    
    mediaRecorderRef.current = mediaRecorder;
    recordedChunksRef.current = [];

    mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
            recordedChunksRef.current.push(event.data);
        }
    };

    mediaRecorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        document.body.appendChild(a);
        a.style.display = 'none';
        a.href = url;
        a.download = `architech_walkthrough_${new Date().toISOString().slice(0,19).replace(/:/g,"-")}.webm`;
        a.click();
        window.URL.revokeObjectURL(url);
    };

    mediaRecorder.start();
    setIsRecording(true);
    setIsPaused(false);
    setIsAutoRotating(true);
  };

  const pauseRecording = () => {
      if (mediaRecorderRef.current && isRecording) {
          if (isPaused) {
              mediaRecorderRef.current.resume();
              setIsPaused(false);
          } else {
              mediaRecorderRef.current.pause();
              setIsPaused(true);
          }
      }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
        mediaRecorderRef.current.stop();
        setIsRecording(false);
        setIsPaused(false);
        setIsAutoRotating(false);
    }
  };

  return (
    <div className="relative w-full h-full">
        <div ref={containerRef} className="w-full h-full bg-[#121212]" />
        
        {/* Tooltip Overlay */}
        {hoverLabel && (
            <div 
                className="fixed bg-black/80 text-white text-xs px-2 py-1 rounded z-50 pointer-events-none shadow-lg border border-white/20 transform -translate-x-1/2 -translate-y-full mt-[-10px]"
                style={{ top: hoverLabel.y, left: hoverLabel.x }}
            >
                {hoverLabel.text}
            </div>
        )}

        {/* Lighting Controls Panel */}
        {showLightingControls && (
             <div className="absolute top-4 right-4 bg-black/80 backdrop-blur rounded-lg p-4 border border-white/10 shadow-2xl z-20 w-64">
                 <h3 className="text-white text-xs font-bold uppercase mb-4 flex items-center"><Sun size={14} className="mr-2"/> Lighting Settings</h3>
                 
                 <div className="space-y-4">
                     <div className="flex bg-white/10 rounded p-1 mb-2">
                        <button onClick={() => setLightSettings(s => ({ ...s, preset: 'day' }))} className={`flex-1 py-1 text-xs rounded ${lightSettings.preset === 'day' ? 'bg-accent text-white' : 'text-gray-400'}`}>Day</button>
                        <button onClick={() => setLightSettings(s => ({ ...s, preset: 'night' }))} className={`flex-1 py-1 text-xs rounded ${lightSettings.preset === 'night' ? 'bg-blue-600 text-white' : 'text-gray-400'}`}>Night</button>
                     </div>

                     <div>
                         <label className="text-[10px] text-gray-400">Ambient Intensity</label>
                         <input type="range" min="0" max="2" step="0.1" value={lightSettings.ambientIntensity} onChange={e => setLightSettings(s => ({...s, ambientIntensity: parseFloat(e.target.value)}))} className="w-full h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer" />
                     </div>
                     <div>
                         <label className="text-[10px] text-gray-400">Directional Intensity</label>
                         <input type="range" min="0" max="3" step="0.1" value={lightSettings.dirIntensity} onChange={e => setLightSettings(s => ({...s, dirIntensity: parseFloat(e.target.value)}))} className="w-full h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer" />
                     </div>
                     <div>
                         <label className="text-[10px] text-gray-400">Light X Position</label>
                         <input type="range" min="-1000" max="1000" step="50" value={lightSettings.dirX} onChange={e => setLightSettings(s => ({...s, dirX: parseFloat(e.target.value)}))} className="w-full h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer" />
                     </div>
                 </div>
             </div>
        )}

        {/* 3D Controls Overlay */}
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center space-x-4 bg-black/60 backdrop-blur rounded-full px-6 py-3 border border-white/10 shadow-2xl z-10">
            <button 
                onClick={() => setShowLightingControls(!showLightingControls)}
                className={`p-2 rounded-full transition-colors ${showLightingControls ? 'bg-white/20 text-white' : 'text-gray-300 hover:bg-white/10'}`}
                title="Lighting Controls"
            >
                <Zap size={20} fill="currentColor" />
            </button>
            <div className="w-px h-6 bg-white/20"></div>

            <button 
                onClick={() => setIsAutoRotating(!isAutoRotating)}
                className={`p-2 rounded-full transition-colors ${isAutoRotating ? 'bg-accent text-white' : 'text-gray-300 hover:bg-white/10'}`}
                title="Auto Rotate Camera"
            >
                {isAutoRotating ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
            </button>
            
            <div className="w-px h-6 bg-white/20"></div>

            {!isRecording ? (
                <button 
                    onClick={startRecording}
                    className="flex items-center space-x-2 text-red-400 hover:text-red-300 transition-colors font-medium text-sm"
                >
                    <div className="w-3 h-3 rounded-full bg-red-500"></div>
                    <span>Rec</span>
                </button>
            ) : (
                <div className="flex items-center space-x-2">
                     <button 
                        onClick={pauseRecording}
                        className="p-1 rounded-full text-white hover:bg-white/10"
                        title={isPaused ? "Resume" : "Pause"}
                    >
                        {isPaused ? <Play size={16} /> : <Pause size={16} />}
                    </button>
                    <button 
                        onClick={stopRecording}
                        className="flex items-center space-x-2 text-white bg-red-600 hover:bg-red-700 px-3 py-1 rounded-full transition-colors font-medium text-sm animate-pulse"
                    >
                        <StopCircle size={16} />
                        <span>Stop</span>
                    </button>
                </div>
            )}
        </div>
        
        <div className="absolute top-4 left-4 pointer-events-none text-white/20 text-[10px] select-none">
            Left Click: Rotate • Right Click: Pan • Scroll: Zoom
        </div>
    </div>
  );
};

export default Viewport3D;
