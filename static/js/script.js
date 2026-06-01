const micBtn = document.getElementById('micBtn');
const chatHistory = document.getElementById('chatHistory');
const statusText = document.getElementById('status');
const ttsAudio = document.getElementById('ttsAudio');
const canvas = document.getElementById('waveform');
const ctx = canvas.getContext('2d');

let isRecording = false;
let recognition = null;
let animationId = null;
let isRequesting = false; // 防重复提交锁

let audioCtx = null;
let analyser = null;
let dataArray = null;
let source = null;

let mediaRecorder = null;
let audioChunks = [];

// 当前 modal 中的 Chart 实例，关闭时统一销毁
let activeCharts = [];

// 初始化语音识别
if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SpeechRecognition();
    recognition.lang = 'zh-CN';
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = async () => {
        isRecording = true;
        micBtn.classList.add('recording');
        statusText.innerText = '正在聆听...';
        await startRealVisualizer();

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            mediaRecorder = new MediaRecorder(stream);
            audioChunks = [];
            mediaRecorder.ondataavailable = (event) => audioChunks.push(event.data);
            mediaRecorder.start();
        } catch (err) {
            console.error('MediaRecorder error:', err);
            statusText.innerText = '麦克风权限被拒绝';
            stopRecording();
        }
    };

    recognition.onresult = (event) => {
        const text = event.results[0][0].transcript;
        const userMsg = addMessage(text, 'user');

        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
            mediaRecorder.onstop = () => {
                const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
                sendToBackend(text, audioBlob, userMsg);
            };
            mediaRecorder.stop();
        } else {
            sendToBackend(text, null, userMsg);
        }
    };

    recognition.onend = () => {
        stopRecording();
    };

    recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        statusText.innerText = '识别出错，请重试';
        stopRecording();
    };
} else {
    statusText.innerText = '浏览器不支持 Web Speech API';
}

micBtn.addEventListener('click', () => {
    if (isRecording) {
        recognition.stop();
    } else {
        recognition.start();
    }
});

const uploadBtn = document.getElementById('uploadBtn');
const fileInput = document.getElementById('fileInput');

uploadBtn.onclick = () => fileInput.click();

fileInput.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // 检查文件大小（前端预检 16MB）
    if (file.size > 16 * 1024 * 1024) {
        addMessage('文件大小超过 16MB 限制，请选择更小的文件。', 'system');
        fileInput.value = '';
        return;
    }

    statusText.innerText = '正在上传文件...';
    const userMsg = addMessage(`📂 ${file.name} (${(file.size / 1024).toFixed(1)}KB)`, 'user');
    sendToBackend("分析该语音内容并提取学术特征", file, userMsg);
    fileInput.value = '';
};

function stopRecording() {
    isRecording = false;
    micBtn.classList.remove('recording');
    statusText.innerText = '准备就绪';
    if (animationId) cancelAnimationFrame(animationId);
}

function addMessage(text, type) {
    const msgDiv = document.createElement('div');
    msgDiv.className = `message ${type}`;
    msgDiv.innerText = text;

    chatHistory.appendChild(msgDiv);
    chatHistory.scrollTop = chatHistory.scrollHeight;
    return msgDiv;
}

async function sendToBackend(text, audioBlob, userMsg) {
    // 防重复提交
    if (isRequesting) {
        addMessage('上一条消息正在处理中，请稍候...', 'system');
        return;
    }

    isRequesting = true;
    micBtn.style.opacity = '0.5';
    micBtn.style.pointerEvents = 'none';

    const thinkingMsg = addMessage("VoxNova 正在分析...", 'ai system');

    try {
        const formData = new FormData();
        formData.append('text', text);
        if (audioBlob) {
            formData.append('audio', audioBlob, 'input.webm');
        }

        const response = await fetch('/api/chat', {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();

        if (thinkingMsg) thinkingMsg.remove();

        const finalText = data.transcript || text;

        // 更新用户消息，附加声学分析触发器
        if (data.acoustic && !data.acoustic.error) {
            userMsg.dataset.acoustic = JSON.stringify(data.acoustic);
            if (audioBlob) {
                userMsg.dataset.audioUrl = URL.createObjectURL(audioBlob);
            }

            const bubbleHtml = `
                <div class="analysis-trigger" onclick="event.stopPropagation(); triggerMacro(this.closest('.message.user'))">
                    🔍 点击查看声学采样分析报告
                </div>
                <div class="text-content">${finalText}</div>
            `;
            userMsg.innerHTML = bubbleHtml;
            userMsg.onclick = () => triggerMacro(userMsg);
        } else if (data.transcript) {
            userMsg.innerText = data.transcript;
        }

        // 即时显示 AI 回复（不再使用打字机效果）
        addMessage(data.reply, 'ai');
        updateUIFeedback(data.sentiment);

        if (data.audio_url) {
            ttsAudio.src = data.audio_url;
            ttsAudio.play();
        }
    } catch (error) {
        if (thinkingMsg) thinkingMsg.remove();
        console.error('Backend error:', error);
        addMessage('通讯异常，请重试。', 'ai');
    } finally {
        isRequesting = false;
        micBtn.style.opacity = '1';
        micBtn.style.pointerEvents = 'auto';
    }
}

function updateUIFeedback(sentiment) {
    if (!sentiment) return;
    const colors = {
        'positive': 'radial-gradient(circle at 0% 0%, rgba(251,191,36,0.1), transparent), radial-gradient(circle at 100% 100%, rgba(139,92,246,0.1), transparent)',
        'negative': 'radial-gradient(circle at 0% 0%, rgba(59,130,246,0.1), transparent), radial-gradient(circle at 100% 100%, rgba(31,41,55,0.1), transparent)'
    };
    document.body.style.background = colors[sentiment.label] || '';
}

function renderMFCCHeatmap(canvasId, matrix) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const rows = matrix.length;
    const cols = matrix[0].length;
    const cellW = canvas.width / cols;
    const cellH = canvas.height / rows;

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const val = matrix[r][c];
            const alpha = Math.min(1, Math.abs(val) / 60);
            ctx.fillStyle = val > 0 ? `rgba(14, 165, 233, ${alpha})` : `rgba(16, 185, 129, ${alpha})`;
            ctx.fillRect(c * cellW, r * cellH, cellW, cellH);
        }
    }
}

function destroyActiveCharts() {
    activeCharts.forEach(chart => {
        if (chart && typeof chart.destroy === 'function') {
            chart.destroy();
        }
    });
    activeCharts = [];
}

function triggerMacro(msg) {
    const acoustic = JSON.parse(msg.dataset.acoustic);
    const modal = document.getElementById('macroModal');
    modal.style.display = 'flex';

    // 先销毁之前的 Chart 实例，防止内存泄漏
    destroyActiveCharts();

    const commonOptions = {
        responsive: true,
        maintainAspectRatio: false,
        elements: { point: { radius: 0 }, line: { tension: 0.3 } },
        plugins: {
            legend: {
                display: true,
                position: 'top',
                align: 'end',
                labels: { color: '#475569', font: { size: 10, weight: '600' }, boxWidth: 12, usePointStyle: true }
            }
        },
        scales: {
            x: { display: false },
            y: {
                grid: { color: 'rgba(0,0,0,0.04)', drawBorder: false },
                ticks: { color: '#94a3b8', font: { size: 9 } }
            }
        }
    };

    // 1. Waveform & F0
    renderLineChart('chart-f0', {
        labels: new Array(100).fill(''),
        datasets: [
            {
                label: '基频 (F0 Hz)',
                data: acoustic.f0,
                borderColor: '#10b981',
                borderWidth: 2,
                yAxisID: 'y'
            },
            {
                label: '波形 (Waveform Envelope)',
                data: acoustic.rms,
                borderColor: '#38bdf8',
                borderWidth: 1.5,
                fill: true,
                backgroundColor: 'rgba(56, 189, 248, 0.2)',
                yAxisID: 'y1'
            },
            {
                label: 'Symmetric Bottom',
                data: acoustic.rms.map(v => -v),
                borderColor: '#38bdf8',
                borderWidth: 1.5,
                fill: true,
                backgroundColor: 'rgba(56, 189, 248, 0.2)',
                yAxisID: 'y1'
            }
        ]
    }, {
        ...commonOptions,
        plugins: {
            ...commonOptions.plugins,
            legend: {
                ...commonOptions.plugins.legend,
                labels: {
                    ...commonOptions.plugins.legend.labels,
                    filter: (item) => item.text !== 'Symmetric Bottom'
                }
            }
        },
        scales: {
            y: { ...commonOptions.scales.y, position: 'left', title: { display: true, text: 'Hz', color: '#94a3b8' } },
            y1: { display: false, position: 'right', min: -0.4, max: 0.4 }
        }
    });

    // 2. Centroid & ZCR
    renderLineChart('chart-spectral', {
        labels: new Array(100).fill(''),
        datasets: [
            { label: '频谱质心 (Centroid)', data: acoustic.centroid, borderColor: '#f97316', borderWidth: 2 },
            { label: '过零率 (ZCR)', data: acoustic.zcr.map(v => v * 8000), borderColor: '#0ea5e9', borderWidth: 1.5 }
        ]
    }, commonOptions);

    // 3. RMS Energy
    renderLineChart('chart-rms', {
        labels: new Array(100).fill(''),
        datasets: [{ label: '能量强度 (RMS)', data: acoustic.rms, borderColor: '#06b6d4', fill: true, backgroundColor: 'rgba(6, 182, 212, 0.1)' }]
    }, commonOptions);

    // 4. Spectrogram (MFCC Heatmap)
    renderMFCCHeatmap('chart-spectrogram', acoustic.mfcc_heatmap);
}

function renderLineChart(canvasId, data, options) {
    const canvasEl = document.getElementById(canvasId);
    const ctx2d = canvasEl.getContext('2d');
    const existing = Chart.getChart(canvasEl);
    if (existing) existing.destroy();
    const chart = new Chart(ctx2d, { type: 'line', data, options });
    activeCharts.push(chart);
    return chart;
}

document.getElementById('closeModal').onclick = () => {
    document.getElementById('macroModal').style.display = 'none';
    destroyActiveCharts();
};

// 点击遮罩层也关闭 modal
document.getElementById('macroModal').onclick = (e) => {
    if (e.target === e.currentTarget) {
        document.getElementById('macroModal').style.display = 'none';
        destroyActiveCharts();
    }
};

async function startRealVisualizer() {
    try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        source = audioCtx.createMediaStreamSource(stream);
        source.connect(analyser);

        dataArray = new Uint8Array(analyser.frequencyBinCount);
        canvas.width = canvas.offsetWidth;
        canvas.height = canvas.offsetHeight;

        function draw() {
            if (!isRecording) return;
            animationId = requestAnimationFrame(draw);
            analyser.getByteFrequencyData(dataArray);
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const barWidth = (canvas.width / dataArray.length) * 2.5;
            let x = 0;
            for (let i = 0; i < dataArray.length; i++) {
                const barHeight = (dataArray[i] / 255) * canvas.height;
                ctx.fillStyle = `rgba(99, 102, 241, ${0.4 + (i / dataArray.length) * 0.6})`;
                ctx.fillRect(x, canvas.height - barHeight, barWidth - 1, barHeight);
                x += barWidth;
            }
        }
        draw();
    } catch (err) {
        console.error('Visualizer error:', err);
    }
}
