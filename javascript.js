'use strict';
const $ = (id) => document.getElementById(id);
const video = $('video');
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
let model;
let stream;
let running = false;
let generation = 0;
let pending = false;
const names = {person:'บุคคล',car:'รถยนต์',bicycle:'จักรยาน',motorcycle:'รถจักรยานยนต์',dog:'สุนัข',cat:'แมว',bus:'รถโดยสาร',truck:'รถบรรทุก',bottle:'ขวด',chair:'เก้าอี้',cellphone:'โทรศัพท์'};
function status(message) {
    $('status').textContent = message;
}
function stop() {
    generation++;
    running = false;
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
    }
    stream = null;
    video.srcObject = null;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    $('placeholder').hidden = false;
    $('start').disabled = pending;
    $('stop').disabled = true;
    $('save').disabled = true;
    $('count').textContent = '0';
    $('fps').textContent = '0';
    $('objects').textContent = 'ยังไม่มีข้อมูล';
    status('ปิดกล้องแล้ว');
}
async function start() {
    if (pending || running) return;
    pending = true;
    const token = ++generation;
    $('start').disabled = true;
    $('stop').disabled = false;
    try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('ต้องเปิดผ่าน HTTPS หรือ localhost');
        status('กำลังโหลดโมเดล AI…');
        if (!model) {
            await tf.ready();
            model = await cocoSsd.load({base:'lite_mobilenet_v2'});
        }
        if (token !== generation) return;
        status('กำลังขออนุญาตใช้กล้อง…');
        const camera = await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:$('camera').value},width:{ideal:1280},height:{ideal:720}}});
        if (token !== generation) {
            camera.getTracks().forEach(track => track.stop());
            return;
        }
        stream = camera;
        video.srcObject = stream;
        await video.play();
        if (token !== generation) return;
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        $('placeholder').hidden = true;
        running = true;
        $('save').disabled = false;
        status('● กำลังตรวจจับวัตถุ');
        detect(token);
    } catch (error) {
        if (token === generation) {
            stop();
            status('ไม่สามารถเริ่มระบบ: ' + error.message);
        }
    } finally {
        pending = false;
        $('start').disabled = running;
    }
}
async function detect(token) {
    if (!running || token !== generation) return;
    const startTime = performance.now();
    try {
        const results = await model.detect(video, 50, Number($('threshold').value) / 100);
        if (!running || token !== generation) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const list = $('objects');
        list.replaceChildren();
        results.forEach((item, index) => {
            const [x,y,w,h] = item.bbox;
            const color = ['#73ff48','#ff5353','#55aaff','#ffd54f'][index % 4];
            const label = `${item.class} ${Math.round(item.score * 100)}%`;
            ctx.strokeStyle = color;
            ctx.lineWidth = 3;
            ctx.strokeRect(x,y,w,h);
            ctx.font = 'bold 18px sans-serif';
            ctx.fillStyle = color;
            const top = Math.max(0,y-24);
            ctx.fillRect(x,top,ctx.measureText(label).width+12,24);
            ctx.fillStyle = '#000';
            ctx.fillText(label,x+6,top+18);
            const row = document.createElement('div');
            row.className = 'object';
            const name = document.createElement('span');
            name.textContent = names[item.class] || item.class;
            const score = document.createElement('span');
            score.textContent = Math.round(item.score*100)+'%';
            score.style.color = color;
            row.append(name,score);
            list.append(row);
        });
        if (!results.length) list.textContent = 'ไม่พบวัตถุ';
        $('count').textContent = results.length;
        $('fps').textContent = (1000/Math.max(1,performance.now()-startTime)).toFixed(1);
        requestAnimationFrame(() => detect(token));
    } catch (error) {
        if (token === generation) {
            stop();
            status('เกิดข้อผิดพลาด: '+error.message);
        }
    }
}
$('start').addEventListener('click',start);
$('stop').addEventListener('click',stop);
$('threshold').addEventListener('input',() => {
    $('thresholdValue').textContent = $('threshold').value+'%';
});
$('save').addEventListener('click',() => {
    if (!running) return;
    const output = document.createElement('canvas');
    output.width = canvas.width;
    output.height = canvas.height;
    const context = output.getContext('2d');
    context.drawImage(video,0,0);
    context.drawImage(canvas,0,0);
    const link = document.createElement('a');
    link.download = `RTODS-${Date.now()}.png`;
    link.href = output.toDataURL('image/png');
    link.click();
});
window.addEventListener('pagehide',stop);
