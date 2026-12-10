// BLEEPS Visual Laboratory: audiovisual patching, six inputs and eight outputs.
// Works with existing words-to-sounds-note events from audioEngine.js.
(() => {
  'use strict';
  document.addEventListener('DOMContentLoaded', () => {
    const $ = id => document.getElementById(id);
    const panel = $('visual-lab'), host = $('visual-canvas');
    if (!panel || !host || typeof p5 === 'undefined') { console.error('BLEEPS: missing visual lab or p5.js'); return; }
    const inputs = [
      ['pitch','Pitch','#36d6ef'], ['duration','Duration','#b59aff'],
      ['waveform','Waveform','#72d99b'], ['notePosition','Note position','#ffc174'],
      ['barNumber','Bar number','#f29dc0'], ['loopNumber','Loop number','#e3db79'],
      ['pitchChange','Pitch change','#e4a4f3'], ['noteCount','Note count','#9de2d1']
    ];
    const outputs = [
      ['vertical','Vertical position'], ['horizontal','Horizontal position'],
      ['size','Shape size'], ['colour','Colour'], ['movement','Movement'],
      ['rotation','Rotation'], ['opacity','Opacity'], ['shapeType','Shape type'],
      ['quantity','Number of shapes'], ['spread','Spread'], ['depth','Depth (3D)']
    ];
    const colours = Object.fromEntries(inputs.map(([id,,color]) => [id,color]));
    const connections = new Set();
    let chosen = null, serial = 0, loopNumber = 0, lastPosition = -1, lastEventAt = 0, previousPitch = null, visual = null;
    const shapes = [];
    let stampLayer = null;
    const wireModifiers = new Map();
    const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
    const norm = (n,a,b) => clamp((n-a)/(b-a),0,1);

    // Hide obsolete one-to-one controls, but retain their IDs for compatibility.
    for (const id of ['pitch-mapping','duration-mapping']) $(id)?.closest('div')?.setAttribute('hidden','');
    const legacyControls = panel.querySelector('.visual-controls');
    if (legacyControls) legacyControls.hidden = true;
    const toggle = $('visual-toggle');
    if (toggle) { toggle.checked = true; toggle.closest('.visual-toggle-control')?.setAttribute('hidden',''); }

    // Blending is a canvas-wide rendering choice, independent of patch cables.
    const blendLabel=document.createElement('label');
    blendLabel.className='visual-blend-control';
    blendLabel.textContent='Layering mode ';
    const blendSelect=document.createElement('select');
    blendSelect.id='visual-blend-mode';
    for(const [value,label] of [['normal','Normal'],['add','Additive'],['multiply','Multiply'],['difference','Difference']]){
      const option=document.createElement('option');option.value=value;option.textContent=label;blendSelect.append(option);
    }
    blendLabel.append(blendSelect);
    host.before(blendLabel);
    const baseColourLabel=document.createElement('label');
    baseColourLabel.className='visual-base-colour-control';
    baseColourLabel.textContent='Base colour ';
    const baseColour=document.createElement('input');
    baseColour.type='color';baseColour.id='visual-base-colour';baseColour.value='#00d4ff';
    baseColour.setAttribute('aria-label','Base shape colour');
    baseColourLabel.append(baseColour);
    host.before(baseColourLabel);
    // Rotate the whole artwork around the canvas centre while playback runs.
    // Negative speeds rotate anticlockwise; zero disables rotation.
    const rotationLabel=document.createElement('label');
    rotationLabel.className='visual-canvas-rotation-control';
    const rotationName=document.createElement('span');
    rotationName.textContent='Canvas rotation';
    const rotationSlider=document.createElement('input');
    rotationSlider.type='range';rotationSlider.id='visual-canvas-rotation';
    rotationSlider.min='-2160';rotationSlider.max='2160';rotationSlider.step='1';rotationSlider.value='0';
    rotationSlider.setAttribute('aria-label','Canvas rotation speed in degrees per second');
    const rotationValue=document.createElement('output');
    rotationValue.htmlFor=rotationSlider.id;
    rotationValue.textContent='Off';
    rotationSlider.addEventListener('input',()=>{
      const speed=Number(rotationSlider.value);
      rotationValue.textContent=speed===0?'Off':`${Math.abs(speed)} deg/s ${speed>0?'clockwise':'anticlockwise'}`;
    });
    const rotationReset=document.createElement('button');
    rotationReset.type='button';
    rotationReset.className='visual-rotation-reset';
    rotationReset.textContent='Reset to 0';
    rotationReset.title='Stop canvas rotation and reset its angle';
    rotationReset.addEventListener('click',()=>{
      rotationSlider.value='0';
      canvasAngle=0;
      rotationSlider.dispatchEvent(new Event('input',{bubbles:true}));
    });
    rotationLabel.append(rotationName,rotationSlider,rotationValue,rotationReset);
    host.before(rotationLabel);
    let canvasAngle=0;
    let lastRotationFrame=null;
    // Optional WEBGL display of the same stamped 2D graphics buffer.
    const modeLabel=document.createElement('label');
    modeLabel.className='visual-3d-mode';
    modeLabel.textContent='Canvas space ';
    const mode=document.createElement('select');mode.id='visual-canvas-space';
    for(const [value,text] of [['2d','2D Canvas'],['3d','3D Space']]){
      const option=document.createElement('option');option.value=value;option.textContent=text;mode.append(option);
    }
    modeLabel.append(mode);host.before(modeLabel);
    const tiltControls=document.createElement('div');tiltControls.className='visual-3d-controls';
    function tiltSlider(axis){
      const label=document.createElement('label');label.textContent=`${axis} tilt `;
      const input=document.createElement('input');input.type='range';
      input.min='-360';input.max='360';input.step='1';input.value='0';
      input.id=`visual-rotation-${axis.toLowerCase()}`;
      const value=document.createElement('output');value.textContent='0 deg/s';
      input.addEventListener('input',()=>value.textContent=`${input.value} deg/s`);
      label.append(input,value);tiltControls.append(label);return input;
    }
    const tiltX=tiltSlider('X'),tiltY=tiltSlider('Y');
    const resetTilts=document.createElement('button');resetTilts.type='button';resetTilts.textContent='Reset 3D tilt';
    resetTilts.addEventListener('click',()=>{
      tiltX.value='0';tiltY.value='0';tiltX.dispatchEvent(new Event('input'));tiltY.dispatchEvent(new Event('input'));
      angleX=0;angleY=0;
    });
    tiltControls.append(resetTilts);host.before(tiltControls);
    tiltControls.hidden=true;
    let angleX=0,angleY=0,threeD=null,liveLayer=null,displayLayer=null;
    const spatialObjects=[];
    const MAX_SPATIAL_OBJECTS=3500;
    const spatialClear=document.createElement('button');
    spatialClear.type='button';spatialClear.className='visual-clear-space';
    spatialClear.textContent='Clear 3D Space';
    spatialClear.addEventListener('click',()=>spatialObjects.length=0);
    tiltControls.append(spatialClear);
    const objectModeLabel=document.createElement('label');
    objectModeLabel.className='visual-object-behaviour';
    const objectModeTitle=document.createElement('span');
    objectModeTitle.textContent='3D object behaviour';
    const objectMode=document.createElement('select');
    objectMode.id='visual-object-behaviour';
    for(const [value,label] of [['together','Rotate Together'],['frozen','Freeze in Space']]){
      const option=document.createElement('option');option.value=value;option.textContent=label;objectMode.append(option);
    }
    const objectModeHelp=document.createElement('small');
    objectModeHelp.textContent='The sculpture rotates as a whole.';
    objectModeLabel.append(objectModeTitle,objectMode,objectModeHelp);
    tiltControls.append(objectModeLabel);

    mode.addEventListener('change',()=>{
      tiltControls.hidden=mode.value!=='3d';
      if(visual?.canvas)visual.canvas.style.display=mode.value==='3d'?'none':'block';
      if(threeD?.canvas)threeD.canvas.style.display=mode.value==='3d'?'block':'none';
    });
    function rotatedAxes(){
      // Same order as p5 rotateX, rotateY, rotateZ (R = Rx * Ry * Rz).
      const cx=Math.cos(angleX),sx=Math.sin(angleX),cy=Math.cos(angleY),sy=Math.sin(angleY);
      const cz=Math.cos(canvasAngle),sz=Math.sin(canvasAngle);
      const rotate=([x,y,z])=>{
        const zx=x*cz-y*sz,zy=x*sz+y*cz;
        const xx=zx*cy+z*sy,zz=-zx*sy+z*cy;
        return [xx,cx*zy-sx*zz,sx*zy+cx*zz];
      };
      return [rotate([1,0,0]),rotate([0,1,0]),rotate([0,0,1])];
    }
    // Fixed screen coordinates are transformed into the rotating group's
    // local coordinates when each 3D object is created.
    function rotatePoint(point){
      const [ex,ey,ez]=rotatedAxes();
      return {
        x:ex[0]*point.x+ey[0]*point.y+ez[0]*point.z,
        y:ex[1]*point.x+ey[1]*point.y+ez[1]*point.z,
        z:ex[2]*point.x+ey[2]*point.y+ez[2]*point.z
      };
    }
    function inverseRotatePoint(point){
      const [ex,ey,ez]=rotatedAxes();
      const dot=a=>a[0]*point.x+a[1]*point.y+a[2]*point.z;
      return {x:dot(ex),y:dot(ey),z:dot(ez)};
    }
    objectMode.addEventListener('change',()=>{
      const freeze=objectMode.value==='frozen';
      // Preserve the current on-screen locations when switching modes.
      for(const object of spatialObjects){
        const updated=freeze?rotatePoint(object):inverseRotatePoint(object);
        Object.assign(object,updated);
      }
      objectModeHelp.textContent=freeze
        ? 'Existing objects stay fixed; rotation changes where new objects are placed.'
        : 'The sculpture rotates as a whole.';
    });
    function worldFromScreen(screenX,screenY,depth){
      const size=visual.width;
      const cameraDistance=(size/2)/Math.tan(Math.PI/6);
      // Perspective projection onto a plane at the requested depth.
      const z=(depth-.5)*size*.9;
      const scale=(cameraDistance-z)/cameraDistance;
      const screenPoint=[(screenX-size/2)*scale,(screenY-size/2)*scale,z];
      const [ex,ey,ez]=rotatedAxes();
      const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
      return {x:dot(screenPoint,ex),y:dot(screenPoint,ey),z:dot(screenPoint,ez)};
    }
    function projectScreenToSurface(screenX,screenY){
      const size=visual.width;
      const distance=(size/2)/Math.tan(Math.PI/6);
      const ray=[screenX-size/2,screenY-size/2,-distance];
      const [ex,ey,n]=rotatedAxes();
      // Front-facing only; edge-on and back-facing strokes are skipped.
      if(n[2]<=0.035)return null;
      const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
      const denominator=dot(n,ray);
      if(Math.abs(denominator)<1e-6)return null;
      const t=-distance*n[2]/denominator;
      if(t<=0)return null;
      const point=[ray[0]*t,ray[1]*t,distance+ray[2]*t];
      const planeSize=size*.86;
      const lx=dot(point,ex),ly=dot(point,ey);
      if(Math.abs(lx)>planeSize/2 || Math.abs(ly)>planeSize/2)return null;
      return {x:size/2+lx*size/planeSize,y:size/2+ly*size/planeSize};
    }


    function hueFromHex(hex){
      const r=parseInt(hex.slice(1,3),16)/255;
      const g=parseInt(hex.slice(3,5),16)/255;
      const b=parseInt(hex.slice(5,7),16)/255;
      const max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;
      if(delta===0)return 0;
      let hue=max===r?((g-b)/delta)%6:max===g?(b-r)/delta+2:(r-g)/delta+4;
      return (hue*60+360)%360;
    }
    const patcher = document.createElement('section'); patcher.className = 'visual-patcher';
    const intro = document.createElement('p');
    intro.textContent = 'Choose a sound or sequence input, then a visual output. Connect one input to many outputs, or several inputs to one output.';
    const settings = document.createElement('div'); settings.className = 'visual-drawing-settings';
    function selector(label, id, choices) {
      const wrap = document.createElement('label'); wrap.className='visual-setting';
      const text=document.createElement('span');text.textContent=label;
      const select=document.createElement('select');select.id=id;
      for(const [value,name] of choices){const option=document.createElement('option');option.value=value;option.textContent=name;select.append(option);}
      const help=document.createElement('small');help.className='visual-setting-help';
      wrap.append(text,select,help);settings.append(wrap);
      return {select,help};
    }
    const pattern = selector('Where do repeated notes appear?', 'visual-behaviour', [
      ['composition','Same places each loop'],['generative','New places each loop']
    ]);
    const persistence = selector('What happens to the shapes?', 'visual-persistence', [
      ['live','Fade away'],['drawing','Stamp onto canvas']
    ]);
    function explain(){
      pattern.help.textContent=pattern.select.value==='composition'?'Musical timing gives notes repeatable positions.':'Each new note can appear somewhere different.';
      persistence.help.textContent=persistence.select.value==='live'?'Shapes disappear after a few seconds.':'Shapes are stamped permanently as pixels, without a shape limit.';
    }
    explain();
    pattern.select.addEventListener('change',explain);
    persistence.select.addEventListener('change',explain);
    const fadeLabel=document.createElement('label');
    fadeLabel.className='visual-setting visual-stamp-fade';
    const fadeTitle=document.createElement('span');fadeTitle.textContent='Canvas fade';
    const fadeSlider=document.createElement('input');fadeSlider.type='range';
    fadeSlider.min='0';fadeSlider.max='100';fadeSlider.step='1';fadeSlider.value='0';
    fadeSlider.id='visual-stamp-fade';
    const fadeOutput=document.createElement('output');fadeOutput.textContent='0% (permanent)';
    fadeSlider.addEventListener('input',()=>{
      fadeOutput.textContent=fadeSlider.value==='0'?'0% (permanent)':`${fadeSlider.value}%`;
    });
    fadeLabel.append(fadeTitle,fadeSlider,fadeOutput);settings.append(fadeLabel);

    // Optional starter patches; a fresh session begins with no connections.
    const presets = {
      'classic': ['pitch:vertical','duration:size','waveform:shapeType','notePosition:horizontal'],
      'colourful': ['pitch:colour','duration:size','barNumber:rotation','waveform:shapeType'],
      'constellation': ['pitch:quantity','duration:spread','notePosition:horizontal','pitchChange:vertical'],
      'evolving': ['loopNumber:colour','noteCount:rotation','duration:opacity','pitch:size']
    };
    const presetLabel=document.createElement('label');
    presetLabel.className='patch-preset-label';
    presetLabel.textContent='Quick-start patch ';
    const presetSelect=document.createElement('select');
    presetSelect.id='patch-preset';
    for(const [value,label] of [
      ['','Empty patch bay'],['classic','Classic visualiser'],
      ['colourful','Colour and shape'],['constellation','Constellation'],
      ['evolving','Evolving artwork']
    ]){
      const option=document.createElement('option');option.value=value;option.textContent=label;presetSelect.append(option);
    }
    presetLabel.append(presetSelect);
    presetSelect.addEventListener('change',()=>{
      connections.clear();
      for(const wire of (presets[presetSelect.value]||[]))connections.add(wire);
      chosen=null;pointerPosition=null;closeSettings();refresh();
    });

    const patchArea=document.createElement('div');patchArea.className='patcher-body';
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.classList.add('patcher-wires');svg.setAttribute('aria-hidden','true');
    const previewSvg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    previewSvg.classList.add('patcher-preview-layer');
    previewSvg.setAttribute('aria-hidden','true');
    const left=document.createElement('div');left.className='patcher-column patcher-sources';
    const right=document.createElement('div');right.className='patcher-column patcher-destinations';
    const leftButtons=new Map(),rightButtons=new Map(),inputCogs=new Map();
    function button(id,name,isSource){
      const b=document.createElement('button');b.type='button';b.className='patch-socket';b.textContent=name;
      b.setAttribute('aria-label',`${isSource?'Sound input':'Visual output'}: ${name}`);
      if(isSource){
        b.style.setProperty('--socket-color',colours[id]);leftButtons.set(id,b);
        const row=document.createElement('div');row.className='patch-input-row';
        const cog=document.createElement('button');cog.type='button';cog.className='patch-input-cog';
        // SVG avoids character-encoding problems with the gear glyph.
        cog.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M10 2h4l.6 2.2 1.7.7 2-1.1 2.8 2.8-1.1 2 .7 1.7L23 11v2l-2.3.7-.7 1.7 1.1 2-2.8 2.8-2-1.1-1.7.7L14 22h-4l-.6-2.2-1.7-.7-2 1.1-2.8-2.8 1.1-2-.7-1.7L1 13v-2l2.3-.7.7-1.7-1.1-2 2.8-2.8 2 1.1 1.7-.7z"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
        cog.title=`Settings for ${name} connections`;
        cog.setAttribute('aria-label',`Settings for ${name} connections`);
        cog.addEventListener('click',()=>openInputSettings(id,cog));
        inputCogs.set(id,cog);row.append(b,cog);left.append(row);
        b.addEventListener('click',()=>{chosen=chosen===id?null:id;pointerPosition=null;refresh();message.textContent=chosen?`Selected ${name}. Choose an output.`:'Selection cancelled.';});
      }else{
        rightButtons.set(id,b);right.append(b);
        b.addEventListener('click',()=>{
          if(!chosen){
            const removed=[...connections].filter(w=>w.endsWith(':'+id));
            for(const wire of removed)connections.delete(wire);
            message.textContent=removed.length?`${name}: connections cleared.`:`${name}: no connections to clear.`;
            closeSettings();refresh();return;
          }
          const key=`${chosen}:${id}`;
          if(connections.has(key))connections.delete(key);else connections.add(key);
          message.textContent=`${key.replace(':',' to ')} ${connections.has(key)?'connected':'disconnected'}.`;
          chosen=null;pointerPosition=null;refresh();
        });
      }
    }
    inputs.forEach(([id,name])=>button(id,name,true));
    outputs.forEach(([id,name])=>button(id,name,false));
    patchArea.append(svg,left,right,previewSvg);
    const message=document.createElement('p');message.className='patcher-status';message.setAttribute('aria-live','polite');message.hidden=true;
    const actions=document.createElement('div');actions.className='visual-reset-actions';
    const clear=document.createElement('button');clear.type='button';clear.textContent='Clear Canvas';
    const reset=document.createElement('button');reset.type='button';reset.textContent='Reset Patcher';
    actions.append(clear,reset);
    clear.addEventListener('click',()=>{shapes.length=0;spatialObjects.length=0;if(stampLayer)stampLayer.clear();message.textContent='Canvas cleared.';});
    reset.addEventListener('click',()=>{connections.clear();presetSelect.value='';chosen=null;pointerPosition=null;closeSettings();refresh();message.textContent='All patch cables removed.';});
    // Connection settings are edited one cable at a time, not in a long list.
    const popover=document.createElement('section');
    popover.className='wire-settings';
    popover.hidden=true;
    popover.setAttribute('aria-label','Selected connection settings');
    const popTitle=document.createElement('strong');
    const popClose=document.createElement('button');popClose.type='button';popClose.textContent='Close';
    const operationLabel=document.createElement('label');operationLabel.textContent='Transformation';
    const operation=document.createElement('select');
    for(const [value,label] of [['normal','Normal'],['invert','Invert'],['randomise','Randomise']]){
      const option=document.createElement('option');option.value=value;option.textContent=label;operation.append(option);
    }
    operationLabel.append(operation);
    const strengthLabel=document.createElement('label');strengthLabel.textContent='Strength';
    const strength=document.createElement('select');
    for(const amount of [0.5,1,2]){
      const option=document.createElement('option');option.value=String(amount);option.textContent=`${amount}x`;strength.append(option);
    }
    strengthLabel.append(strength);
    const removeWire=document.createElement('button');removeWire.type='button';removeWire.textContent='Remove connection';
    const inputWirePicker=document.createElement('select');
    inputWirePicker.setAttribute('aria-label','Connection from this input');
    inputWirePicker.addEventListener('change',()=>{
      if(connections.has(inputWirePicker.value))selectWire(inputWirePicker.value);
    });
    popover.append(popTitle,popClose,inputWirePicker,operationLabel,strengthLabel,removeWire);
    let activeWire=null;
    let settingsSource=null;
    const backdrop=document.createElement('div');
    backdrop.className='wire-settings-backdrop';
    backdrop.hidden=true;
    backdrop.addEventListener('click',closeSettings);
    document.body.append(backdrop);
    function closeSettings(){
      popover.hidden=true;
      backdrop.hidden=true;
      activeWire=null;
      settingsSource=null;
    }
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape' && !popover.hidden){event.preventDefault();closeSettings();}
    });
    function openInputSettings(id,cog){
      const available=[...connections].filter(w=>w.startsWith(id+':'));
      if(!available.length){message.textContent=`${id}: connect an output first.`;return;}
      settingsSource=id;
      selectWire(available[0]);
      positionSettings(cog);
    }
    function positionSettings(anchor){
      const rect=(anchor || patchArea).getBoundingClientRect();
      const width=300;
      const margin=12;
      const left=Math.max(margin,Math.min(window.innerWidth-width-margin,rect.right+12));
      const height=popover.offsetHeight || 240;
      const top=Math.max(margin,Math.min(window.innerHeight-height-margin,rect.top));
      popover.style.left=`${left}px`;
      popover.style.top=`${top}px`;
    }
    function selectWire(wire){
      if(!connections.has(wire))return;
      activeWire=wire;
      const state=wireModifiers.get(wire)||{operation:'normal',strength:1};
      wireModifiers.set(wire,state);
      popTitle.textContent=wire.replace(':',' to ');
      if(settingsSource){
        // An input can feed several outputs: choose which cable to edit.
        const options=[...connections].filter(w=>w.startsWith(settingsSource+':'));
        connectionSelect.replaceChildren();
        for(const key of options){const option=document.createElement('option');option.value=key;option.textContent=key.replace(':',' to ');connectionSelect.append(option);}
        connectionSelect.value=wire;
        inputWirePicker.replaceChildren();
        for(const key of options){
          const option=document.createElement('option');option.value=key;option.textContent=key.replace(':',' to ');
          inputWirePicker.append(option);
        }
        inputWirePicker.value=wire;
        inputWirePicker.hidden=options.length<2;
      } else {
        inputWirePicker.hidden=true;
      }
      operation.value=state.operation;
      strength.value=String(state.strength);
      backdrop.hidden=false;
      popover.hidden=false;
      positionSettings(inputCogs.get(wire.split(':')[0]));
    }
    popClose.addEventListener('click',closeSettings);
    operation.addEventListener('change',()=>{if(activeWire)wireModifiers.get(activeWire).operation=operation.value;});
    strength.addEventListener('change',()=>{if(activeWire)wireModifiers.get(activeWire).strength=Number(strength.value);});
    removeWire.addEventListener('click',()=>{
      if(activeWire)connections.delete(activeWire);
      closeSettings();refresh();
    });
    // Keyboard/touch alternative to selecting the SVG paths.
    const connectionsBar=document.createElement('div');connectionsBar.className='wire-connection-list';
    const connectionsLabel=document.createElement('label');connectionsLabel.textContent='Edit a connection';
    const connectionSelect=document.createElement('select');
    connectionSelect.setAttribute('aria-label','Choose connection to edit');
    const editConnection=document.createElement('button');editConnection.type='button';editConnection.textContent='Settings';
    editConnection.addEventListener('click',()=>selectWire(connectionSelect.value));
    connectionsBar.append(connectionsLabel,connectionSelect,editConnection);
    document.body.append(popover);
    patcher.append(settings,intro,presetLabel,patchArea,actions);
    connectionSelect.addEventListener('change',()=>{
      if(!popover.hidden && connections.has(connectionSelect.value))selectWire(connectionSelect.value);
    });
    function refreshConnectionList(){
      const previous=connectionSelect.value;
      connectionSelect.replaceChildren();
      for(const wire of connections){
        const option=document.createElement('option');option.value=wire;option.textContent=wire.replace(':',' to ');connectionSelect.append(option);
      }
      if(connections.has(previous))connectionSelect.value=previous;
      connectionsBar.hidden=connections.size===0;
      if(activeWire&&!connections.has(activeWire))closeSettings();
    }
    host.before(patcher);

    // Temporary cable follows the pointer after an input is selected.
    let pointerPosition=null;
    function cancelCable(){chosen=null;pointerPosition=null;refresh();}
    patchArea.addEventListener('pointermove',event=>{
      if(!chosen)return;
      const rect=patchArea.getBoundingClientRect();
      pointerPosition={x:event.clientX-rect.left,y:event.clientY-rect.top};
      drawWires();
    });
    document.addEventListener('pointermove',event=>{
      if(!chosen)return;
      const rect=patchArea.getBoundingClientRect();
      pointerPosition={x:Math.max(0,Math.min(rect.width,event.clientX-rect.left)),
        y:Math.max(0,Math.min(rect.height,event.clientY-rect.top))};
      drawWires();
    });
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape' && chosen){event.preventDefault();cancelCable();}
    });
    function drawWires(){
      svg.replaceChildren();previewSvg.replaceChildren();const rect=patchArea.getBoundingClientRect();if(!rect.width||!rect.height)return;
      svg.setAttribute('viewBox',`0 0 ${rect.width} ${rect.height}`);
      previewSvg.setAttribute('viewBox',`0 0 ${rect.width} ${rect.height}`);
      for(const wire of connections){
        const [a,b]=wire.split(':');const from=leftButtons.get(a)?.getBoundingClientRect(),to=rightButtons.get(b)?.getBoundingClientRect();
        if(!from||!to)continue;
        const x1=from.right-rect.left,y1=from.top+from.height/2-rect.top;
        const x2=to.left-rect.left,y2=to.top+to.height/2-rect.top;
        const bend=Math.max(15,(x2-x1)*.45);
        const path=document.createElementNS('http://www.w3.org/2000/svg','path');
        path.setAttribute('d',`M${x1} ${y1} C${x1+bend} ${y1} ${x2-bend} ${y2} ${x2} ${y2}`);
        path.setAttribute('fill','none');path.setAttribute('stroke',colours[a]);path.setAttribute('stroke-width','3');path.setAttribute('stroke-linecap','round');
        // Visible cable plus a generous transparent hit target for mouse/touch.
        svg.append(path);
        // Modular-style jack rings at both ends of the patch cable.
        for (const [cx, cy] of [[x1, y1], [x2, y2]]) {
          const jack=document.createElementNS('http://www.w3.org/2000/svg','circle');
          jack.setAttribute('cx',String(cx));
          jack.setAttribute('cy',String(cy));
          jack.setAttribute('r','5');
          jack.setAttribute('fill','#171717');
          jack.setAttribute('stroke',colours[a]);
          jack.setAttribute('stroke-width','2.5');
          jack.style.pointerEvents='none';
          svg.append(jack);
        }
        const hit=document.createElementNS('http://www.w3.org/2000/svg','path');
        hit.setAttribute('d',path.getAttribute('d'));
        hit.setAttribute('stroke','transparent');hit.setAttribute('stroke-width','20');
        hit.setAttribute('fill','none');hit.style.pointerEvents='stroke';
        hit.style.cursor='pointer';
        hit.addEventListener('click',()=>selectWire(wire));
        svg.append(hit);
      }
      if(chosen && pointerPosition){
        const from=leftButtons.get(chosen)?.getBoundingClientRect();
        if(from){
          const x1=from.right-rect.left,y1=from.top+from.height/2-rect.top;
          const x2=pointerPosition.x,y2=pointerPosition.y;
          const bend=Math.max(15,Math.abs(x2-x1)*.45);
          const temporary=document.createElementNS('http://www.w3.org/2000/svg','path');
          temporary.setAttribute('d',`M${x1} ${y1} C${x1+bend} ${y1} ${x2-bend} ${y2} ${x2} ${y2}`);
          temporary.setAttribute('stroke',colours[chosen]);
          temporary.setAttribute('stroke-width','3');
          temporary.setAttribute('stroke-dasharray','6 5');
          temporary.setAttribute('fill','none');
          temporary.style.pointerEvents='none';
          temporary.classList.add('patch-cable-preview');
          previewSvg.append(temporary);
        }
      }
    }
    function refresh(){
      leftButtons.forEach((b,id)=>b.setAttribute('aria-pressed',String(chosen===id)));
      rightButtons.forEach((b,id)=>b.classList.toggle('connected',[...connections].some(w=>w.endsWith(':'+id))));
      inputCogs.forEach((b,id)=>{b.disabled=![...connections].some(w=>w.startsWith(id+':'));});
      drawWires();
      refreshConnectionList();
    }
    refresh();window.addEventListener('resize',drawWires);
    if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>requestAnimationFrame(drawWires)).observe(patchArea);

    function addNote(detail){
      if(!visual || !Number.isFinite(Number(detail.frequency)))return;
      const position=Number(detail.notePositionTicks)||0,total=Math.max(1,Number(detail.totalSequenceTicks)||1);
      const eventAt = performance.now();
      // A repeated single-note loop may revisit the exact same position.
      // Ignore simultaneous events while recognising a later repetition.
      if(lastPosition>=0 && position<=lastPosition && eventAt-lastEventAt>80)loopNumber++;
      lastPosition=position;
      lastEventAt=eventAt;
      const barElement=document.querySelectorAll('#sequencer .bar')[Number(detail.barIndex)||0];
      const frequency=barElement?.dataset.quantise==='true'
        ? 440*Math.pow(2,Math.round(12*Math.log2(Number(detail.frequency)/440))/12)
        : Number(detail.frequency);
      // Equal spacing per octave across the supported frequency range.
      const pitch=norm(Math.log2(Math.max(20,frequency)),Math.log2(20),Math.log2(10000));
      const duration=norm(Number(detail.duration)||1,.125,5);
      const wave=['sine','square','triangle','sawtooth'].indexOf(detail.waveform);
      const waveform=wave<0?0:wave/3;
      const time=norm(position,0,total);
      const barCount=Number(document.getElementById('segment-count')?.value)||4;
      const bar=norm(Number(detail.barIndex)||0,0,Math.max(1,barCount-1));
      const pitchChange = previousPitch === null ? 0.5 : norm(Number(detail.frequency)-previousPitch,-800,800);
      previousPitch = Number(detail.frequency);
      const values={pitch,duration,waveform,notePosition:time,barNumber:bar,
        loopNumber:(loopNumber%12)/11,pitchChange,noteCount:(serial%32)/31};
      const sourcesFor=output=>[...connections].filter(w=>w.endsWith(':'+output)).map(w=>{
        const original=values[w.split(':')[0]];
        const modifier=wireModifiers.get(w)||{operation:'normal',strength:1};
        const transformed=modifier.operation==='invert'?1-original:
          modifier.operation==='randomise'?Math.random():original;
        return clamp((transformed-0.5)*modifier.strength+0.5,0,1);
      });
      const value=(output,fallback=.5)=>{const v=sourcesFor(output);return v.length?v.reduce((a,b)=>a+b,0)/v.length:fallback;};
      const count=serial++;
      const hasHorizontal=sourcesFor('horizontal').length>0;
      const x=hasHorizontal?25+value('horizontal')*(visual.width-50):
        pattern.select.value==='composition'?25+time*(visual.width-50):25+(count*73)%Math.max(1,visual.width-50);
      const y=visual.height-25-value('vertical')*(visual.height-50);
      const size=14+value('size')*65;
      const hue=180+value('colour')*160;
      const rotation=value('rotation',0)*Math.PI*2;
      const alpha=25+value('opacity',1)*70;
      const shapeType=sourcesFor('shapeType').length?Math.min(3,Math.floor(value('shapeType')*3.999)):0;
      const quantity=sourcesFor('quantity').length?1+Math.floor(value('quantity')*7.999):1;
      const speed=value('movement',0)*3;
      for(let i=0;i<quantity;i++){
        const angle=(i/quantity)*Math.PI*2;
        const spread=quantity===1?0:Math.min(95,5+value('spread',0.5)*90);
        // The mapping chooses a fixed SCREEN position. Convert it to the
        // currently rotating artwork's local coordinates at the moment of birth.
        // The shape is stamped at that screen position, then travels with the
        // rotating artwork on subsequent frames.
        const screenX=x+Math.cos(angle)*spread;
        const screenY=y+Math.sin(angle)*spread;
        const cx=visual.width/2,cy=visual.height/2;
        const dx=screenX-cx,dy=screenY-cy;
        const c=Math.cos(canvasAngle),sn=Math.sin(canvasAngle);
        if(mode.value==='3d'){
          const local=worldFromScreen(screenX,screenY,value('depth',.5));
          // Frozen mode rotates the placement coordinate forward, then stores
          // the result in world space; existing objects do not move.
          const world=objectMode.value==='frozen'
            ? rotatePoint({x:screenX-visual.width/2,y:screenY-visual.height/2,
                z:(value('depth',.5)-.5)*visual.width*.9})
            : local;
          spatialObjects.push({ ...world,size,hue,rotation,alpha,speed,shapeType,
            age:0,persistent:persistence.select.value==='drawing',
            colourHue:hueFromHex(baseColour.value), born:performance.now() });
          if(spatialObjects.length>MAX_SPATIAL_OBJECTS)spatialObjects.splice(0,spatialObjects.length-MAX_SPATIAL_OBJECTS);
          continue;
        }
        const projected=null;
        const localX=projected?projected.x:cx+dx*c+dy*sn;
        const localY=projected?projected.y:cy-dx*sn+dy*c;
        const item={x:localX,y:localY,size,hue,rotation,alpha,speed,shapeType,
          age:0,persistent:persistence.select.value==='drawing'};
        if(item.persistent && stampLayer){
          // Stamping uses the canvas's local coordinates computed above.
          // The stamp is permanent even when the artwork rotates later.
          stampShape(item);
        } else {
          shapes.push(item);
        }
      }
      while(shapes.length>700)shapes.shift();
    }
    window.addEventListener('words-to-sounds-note',event=>addNote(event.detail||{}));
    function stampShape(shape,target=stampLayer){
      if(!target)return;
      const g=target;
      const blend={normal:g.BLEND,add:g.ADD,multiply:g.MULTIPLY,difference:g.DIFFERENCE};
      g.blendMode(blend[blendSelect.value]||g.BLEND);
      g.push();g.translate(shape.x,shape.y);g.rotate(shape.rotation);
      g.fill((shape.hue-260+hueFromHex(baseColour.value)+360)%360,80,90,shape.alpha);
      const r=shape.size;
      if(shape.shapeType===1)g.rect(-r/2,-r/2,r,r,3);
      else if(shape.shapeType===2)g.triangle(0,-r/2,-r/2,r/2,r/2,r/2);
      else if(shape.shapeType===3)g.quad(-r/2,r/2,r/2,-r/2,r/2,r/2,-r/2,r/2);
      else g.circle(0,0,r);
      g.pop();g.blendMode(g.BLEND);
    }
    visual=new p5(p=>{
      function makeStampLayer(size){
        const old=stampLayer;
        stampLayer=p.createGraphics(size,size);
        stampLayer.colorMode(p.HSB,360,100,100,100);
        stampLayer.noStroke();
        stampLayer.clear();
        if(old){stampLayer.image(old,0,0,size,size);old.remove();}
        if(liveLayer)liveLayer.remove();
        if(displayLayer)displayLayer.remove();
        liveLayer=p.createGraphics(size,size);
        displayLayer=p.createGraphics(size,size);
        liveLayer.colorMode(p.HSB,360,100,100,100);
        liveLayer.noStroke();
      }
      p.setup=()=>{
        const size=Math.max(280,Math.min(600,host.clientWidth||500));
        p.createCanvas(size,size).parent(host);
        p.colorMode(p.HSB,360,100,100,100);p.noStroke();
        makeStampLayer(size);
      };
      p.draw=()=>{
        // The Visualise workspace can resize p5 directly on tab changes.
        // Keep the offscreen stamp buffer in sync without losing its pixels.
        if(stampLayer && (stampLayer.width!==p.width || stampLayer.height!==p.height)){
          makeStampLayer(p.width);
          if(liveLayer){liveLayer.resizeCanvas(p.width,p.height);liveLayer.clear();}
        }
        p.blendMode(p.BLEND);
        p.background(220,30,10);
        const blendModes={normal:p.BLEND,add:p.ADD,multiply:p.MULTIPLY,difference:p.DIFFERENCE};
        // Fade previously stamped pixels, not individual objects.
        // Alpha is removed gradually in real time, regardless of frame rate.
        if(stampLayer && Number(fadeSlider.value)>0){
          const fadeRate=Number(fadeSlider.value)/100;
          const fraction=1-Math.exp(-fadeRate*Math.min(p.deltaTime,100)/1000*3);
          const ctx=stampLayer.drawingContext;
          ctx.save();ctx.globalCompositeOperation='destination-out';
          ctx.fillStyle=`rgba(0,0,0,${fraction})`;
          ctx.fillRect(0,0,stampLayer.width,stampLayer.height);
          ctx.restore();
        }
        const rotationSpeed=Number(rotationSlider.value)||0;
        const now=performance.now();
        if(typeof Tone!=='undefined' && Tone.Transport.state==='started'){
          if(lastRotationFrame!==null){
            const elapsed=Math.min((now-lastRotationFrame)/1000,0.25);
            canvasAngle=(canvasAngle+rotationSpeed*Math.PI/180*elapsed)%(Math.PI*2);
            if(mode.value==='3d'){
              angleX=(angleX+Number(tiltX.value)*Math.PI/180*elapsed)%(Math.PI*2);
              angleY=(angleY+Number(tiltY.value)*Math.PI/180*elapsed)%(Math.PI*2);
            }
          }
          lastRotationFrame=now;
        } else {
          lastRotationFrame=null;
        }
        p.push();
        p.translate(p.width/2,p.height/2);
        p.rotate(canvasAngle);
        p.translate(-p.width/2,-p.height/2);
        // The stored artwork is already composited; only the transient shapes
        // need their original per-frame blend mode.
        if(stampLayer){p.blendMode(p.BLEND);p.image(stampLayer,0,0,p.width,p.height);}
        p.blendMode(blendModes[blendSelect.value] || p.BLEND);
        for(let i=shapes.length-1;i>=0;i--){
          const s=shapes[i];if(!s.persistent)s.age+=p.deltaTime/1000;
          if(!s.persistent && s.age>3.5){shapes.splice(i,1);continue;}
          const opacity=s.persistent?s.alpha:s.alpha*clamp(1-s.age/3.5,0,1);
          p.push();p.translate(s.x,s.y-(s.persistent?0:s.age*s.speed*18));p.rotate(s.rotation);
          p.fill((s.hue-260+hueFromHex(baseColour.value)+360)%360,80,90,opacity);
          const r=s.size;
          if(s.shapeType===1)p.rect(-r/2,-r/2,r,r,3);
          else if(s.shapeType===2)p.triangle(0,-r/2,-r/2,r/2,r/2,r/2);
          else if(s.shapeType===3)p.quad(-r/2,r/2,r/2,-r/2,r/2,r/2,-r/2,r/2);
          else p.circle(0,0,r);
          p.pop();
        }
        p.pop();
        p.blendMode(p.BLEND);
        // Compose temporary Live shapes over stamped pixels for the 3D texture.
        // The underlying stamp layer remains untouched.
        if(mode.value==='3d' && displayLayer && liveLayer){
          liveLayer.clear();
          for(const shape of shapes){
            const alpha=shape.alpha*clamp(1-shape.age/3.5,0,1);
            stampShape({...shape,alpha},liveLayer);
          }
          displayLayer.clear();
          displayLayer.image(stampLayer,0,0);
          displayLayer.image(liveLayer,0,0);
        }
      };
      p.windowResized=()=>{
        const size=Math.max(280,Math.min(600,host.clientWidth||500));
        if(size!==p.width){p.resizeCanvas(size,size);makeStampLayer(size);}
      };
    });
    // Independent WEBGL display: the original 2D stamping system stays intact.
    threeD=new p5(q=>{
      q.setup=()=>{
        const size=visual.width;
        q.createCanvas(size,size,q.WEBGL).parent(host);
        q.canvas.classList.add('bleeps-webgl-canvas');
        q.canvas.style.display='none';
        q.noStroke();
      };
      q.draw=()=>{
        if(mode.value!=='3d')return;
        q.background(17,19,26);
        q.ambientLight(110);
        q.directionalLight(255,255,255,-.4,-.5,-1);
        q.push();
        if(objectMode.value==='together'){
          q.rotateX(angleX);q.rotateY(angleY);q.rotateZ(canvasAngle);
        }
        const fade=Number(fadeSlider.value)/100;
        for(let i=spatialObjects.length-1;i>=0;i--){
          const o=spatialObjects[i];
          const elapsed=Math.min(q.deltaTime,100)/1000;
          o.age+=elapsed;
          if(!o.persistent && o.age>3.5){spatialObjects.splice(i,1);continue;}
          if(o.persistent && fade>0 && o.age>0){
            o.alpha*=Math.exp(-fade*elapsed*3);
            if(o.alpha<1){spatialObjects.splice(i,1);continue;}
          }
          q.push();
          q.translate(o.x,o.y,o.z);
          q.rotateZ(o.rotation);
          const hue=(o.hue-260+o.colourHue+360)%360;
          q.colorMode(q.HSB,360,100,100,100);
          const alpha=o.persistent?o.alpha:o.alpha*Math.max(0,1-o.age/3.5);
          q.fill(hue,80,90,alpha);
          q.noStroke();
          const r=Math.max(2,o.size);
          if(o.shapeType===1)q.box(r);
          else if(o.shapeType===2)q.cone(r*.55,r,8,1);
          else if(o.shapeType===3)q.cone(r*.65,r,4,1);
          else q.sphere(r*.5,10,7);
          q.pop();
        }
        q.pop();
      };
      q.windowResized=()=>{
        if(visual && (q.width!==visual.width || q.height!==visual.height))q.resizeCanvas(visual.width,visual.height);
      };
    });
    // Public hook for workspace.js to refresh the patch cables after tab switching.
    window.bleepsRefreshPatcher=()=>requestAnimationFrame(drawWires);
  });
})();
