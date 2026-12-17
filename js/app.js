// ============================================================================
// APPLICATION STATE & PERSISTENCE (localStorage)
// ============================================================================
const TOTAL_DURATION_SECONDS = 100 * 60; // 100 minutes = 6000 seconds
const STORAGE_KEY = "tbs_utbk_state_v1";

function createInitialState() {
    return {
        hasStarted: false,
        accessToken: "",
        student: { name: "", school: "", target: "" },
        currentIndex: 0,
        answers: new Array(QUESTIONS.length).fill(null), // null or 0..4
        flags: new Array(QUESTIONS.length).fill(false),
        secondsRemaining: TOTAL_DURATION_SECONDS,
        timerInterval: null,
        isFinished: false,
        diagnosticResult: null
    };
}

let state = createInitialState();

function saveState() {
    if (!state.hasStarted && !state.isFinished) return;
    try {
        const payload = {
            hasStarted: state.hasStarted,
            accessToken: state.accessToken,
            student: state.student,
            currentIndex: state.currentIndex,
            answers: state.answers,
            flags: state.flags,
            secondsRemaining: state.secondsRemaining,
            isFinished: state.isFinished,
            diagnosticResult: state.diagnosticResult,
            savedAt: Date.now()
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (err) {
        // Ignore storage quota or private-mode errors gracefully
    }
}

function loadState() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (
            !parsed ||
            typeof parsed !== "object" ||
            !parsed.student ||
            !Array.isArray(parsed.answers) ||
            parsed.answers.length !== QUESTIONS.length ||
            !Array.isArray(parsed.flags) ||
            parsed.flags.length !== QUESTIONS.length
        ) {
            return null;
        }
        return parsed;
    } catch (err) {
        return null;
    }
}

function clearState() {
    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch (err) {
        // Ignore storage errors
    }
}

function isValidAccessToken(inputToken) {
    if (typeof APP_CONFIG === "undefined" || !APP_CONFIG.requireToken) {
        return true;
    }
    const normalized = String(inputToken || "").trim().toUpperCase();
    if (!normalized || !Array.isArray(APP_CONFIG.validTokens)) {
        return false;
    }
    return APP_CONFIG.validTokens.some(
        token => String(token).trim().toUpperCase() === normalized
    );
}

function showFormError(message) {
    const errorEl = document.getElementById("form-error");
    errorEl.textContent = message;
    errorEl.classList.remove("hidden");
}

// ============================================================================
// INITIALIZATION & NAVIGATION
// ============================================================================
document.getElementById("start-form").addEventListener("submit", function (e) {
    e.preventDefault();
    const name = document.getElementById("student-name").value.trim();
    const school = document.getElementById("student-school").value.trim();
    const target = document.getElementById("student-target").value.trim();
    const token = document.getElementById("student-token").value.trim().toUpperCase();

    if (!name || !school || !token) {
        showFormError("Mohon isi Nama Lengkap, Asal Sekolah/Kelas, dan Token Akses terlebih dahulu.");
        return;
    }

    if (!isValidAccessToken(token)) {
        showFormError("Token akses tidak valid atau sudah tidak berlaku. Hubungi pengawas untuk mendapatkan token yang benar.");
        return;
    }

    document.getElementById("form-error").classList.add("hidden");
    state.hasStarted = true;
    state.accessToken = token;
    state.student = { name, school, target: target || "Umum / Belum Ditentukan" };
    document.getElementById("header-student-name").textContent = state.student.name;
    document.getElementById("header-student-school").textContent = state.student.school;

    // Switch screens
    document.getElementById("landing-screen").classList.add("hidden");
    document.getElementById("exam-screen").classList.remove("hidden");
    document.getElementById("exam-screen").classList.add("flex");

    buildNavigationGrids();
    renderQuestion(0);
    saveState();
    startTimer();
});

function startTimer() {
    if (state.timerInterval) {
        clearInterval(state.timerInterval);
    }
    updateTimerDisplay();
    state.timerInterval = setInterval(() => {
        if (state.secondsRemaining <= 0) {
            clearInterval(state.timerInterval);
            state.timerInterval = null;
            showToast("Waktu habis! Jawaban Anda dikumpulkan otomatis.");
            finishExam();
            return;
        }
        state.secondsRemaining--;
        updateTimerDisplay();
        saveState();
    }, 1000);
}

function updateTimerDisplay() {
    const mins = Math.floor(state.secondsRemaining / 60);
    const secs = state.secondsRemaining % 60;
    const formatted = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    document.getElementById("timer-display").textContent = formatted;

    const timerBox = document.getElementById("timer-box");
    const timerIcon = document.getElementById("timer-icon");
    if (state.secondsRemaining < 300) { // < 5 minutes warning
        timerBox.classList.remove("bg-slate-900");
        timerBox.classList.add("bg-rose-600", "animate-pulse");
        timerIcon.classList.remove("text-indigo-400");
        timerIcon.classList.add("text-white");
    } else {
        timerBox.classList.add("bg-slate-900");
        timerBox.classList.remove("bg-rose-600", "animate-pulse");
        timerIcon.classList.add("text-indigo-400");
        timerIcon.classList.remove("text-white");
    }
}

function buildNavigationGrids() {
    for (let sub = 0; sub < 4; sub++) {
        const container = document.getElementById(`grid-sub-${sub}`);
        container.innerHTML = "";
        const start = sub * 25;
        const end = start + 25;
        for (let i = start; i < end; i++) {
            const btn = document.createElement("button");
            btn.id = `nav-btn-${i}`;
            btn.textContent = i + 1;
            btn.onclick = () => renderQuestion(i);
            btn.className = "h-8 rounded-lg text-xs font-bold border transition flex items-center justify-center cursor-pointer bg-white border-slate-300 text-slate-700 hover:bg-slate-100";
            container.appendChild(btn);
        }
    }
}

function updateNavGridStyles() {
    let answeredCount = 0;
    for (let i = 0; i < 100; i++) {
        if (state.answers[i] !== null) answeredCount++;
        const btn = document.getElementById(`nav-btn-${i}`);
        if (!btn) continue;

        let classes = "h-8 rounded-lg text-xs font-bold border transition flex items-center justify-center cursor-pointer ";
        if (state.flags[i]) {
            classes += "bg-amber-400 border-amber-500 text-slate-900 ";
        } else if (state.answers[i] !== null) {
            classes += "bg-emerald-500 border-emerald-600 text-white ";
        } else {
            classes += "bg-white border-slate-300 text-slate-700 hover:bg-slate-100 ";
        }

        if (i === state.currentIndex) {
            classes += "ring-2 ring-indigo-600 ring-offset-1 ";
        }
        btn.className = classes;
    }
    document.getElementById("answered-counter").textContent = answeredCount;
}

function renderQuestion(index) {
    state.currentIndex = index;
    const qObj = QUESTIONS[index];
    const subMeta = SUBTEST_META[qObj.cat];

    // Badges
    document.getElementById("q-number-badge").textContent = `Soal No. ${qObj.id}`;
    const catBadge = document.getElementById("q-category-badge");
    catBadge.textContent = subMeta.name;
    catBadge.className = `px-3 py-1 rounded-lg text-xs font-semibold ${subMeta.badgeClass}`;

    // Active subtest tabs
    for (let s = 0; s < 4; s++) {
        const dTab = document.getElementById(`tab-sub-${s}`);
        const mTab = document.getElementById(`mtab-sub-${s}`);
        if (s === qObj.cat) {
            dTab.className = "sub-tab px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-indigo-700 shadow-2xs transition cursor-pointer";
            mTab.className = "msub-tab shrink-0 px-3 py-1 rounded-lg text-xs font-bold bg-indigo-600 text-white transition";
        } else {
            dTab.className = "sub-tab px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 transition cursor-pointer";
            mTab.className = "msub-tab shrink-0 px-3 py-1 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200 transition";
        }
    }

    // Stimulus
    const stimBox = document.getElementById("q-stimulus-box");
    if (qObj.stimulus) {
        stimBox.textContent = qObj.stimulus;
        stimBox.classList.remove("hidden");
    } else {
        stimBox.classList.add("hidden");
    }

    // Question text
    document.getElementById("q-text").textContent = qObj.q;

    // Options
    const optContainer = document.getElementById("q-options");
    optContainer.innerHTML = "";
    const letters = ["A", "B", "C", "D", "E"];

    qObj.opts.forEach((optText, optIdx) => {
        const isSelected = state.answers[index] === optIdx;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.onclick = () => selectOption(optIdx);
        btn.className = isSelected
            ? "w-full text-left p-3.5 sm:p-4 rounded-xl border-2 border-indigo-600 bg-indigo-50/70 flex items-start gap-3.5 transition cursor-pointer"
            : "w-full text-left p-3.5 sm:p-4 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-slate-50 flex items-start gap-3.5 transition cursor-pointer";

        btn.innerHTML = `
            <span class="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                isSelected ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"
            }">${letters[optIdx]}</span>
            <span class="text-sm sm:text-[15px] ${isSelected ? "font-semibold text-indigo-950" : "text-slate-800"} leading-relaxed">${optText}</span>
        `;
        optContainer.appendChild(btn);
    });

    // Flag button state
    const flagBtn = document.getElementById("btn-flag");
    const flagText = document.getElementById("btn-flag-text");
    if (state.flags[index]) {
        flagBtn.className = "px-4 py-2.5 rounded-xl border-2 border-amber-500 bg-amber-400 text-slate-900 font-bold text-sm flex items-center gap-2 transition cursor-pointer";
        flagText.textContent = "Ditandai Ragu";
    } else {
        flagBtn.className = "px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold text-sm flex items-center gap-2 transition cursor-pointer";
        flagText.textContent = "Ragu-ragu";
    }

    // Prev / Next buttons
    document.getElementById("btn-prev").disabled = index === 0;
    const nextText = document.getElementById("btn-next-text");
    if (index === 99) {
        nextText.textContent = "Selesai Tes";
    } else {
        nextText.textContent = "Selanjutnya";
    }

    updateNavGridStyles();
    saveState();
}

function selectOption(optIdx) {
    state.answers[state.currentIndex] = optIdx;
    renderQuestion(state.currentIndex);
}

function toggleFlag() {
    state.flags[state.currentIndex] = !state.flags[state.currentIndex];
    renderQuestion(state.currentIndex);
}

function prevQuestion() {
    if (state.currentIndex > 0) {
        renderQuestion(state.currentIndex - 1);
    }
}

function nextQuestion() {
    if (state.currentIndex < 99) {
        renderQuestion(state.currentIndex + 1);
    } else {
        openSubmitModal();
    }
}

function jumpToSubtest(subIndex) {
    renderQuestion(subIndex * 25);
}

// ============================================================================
// SUBMIT MODAL & SCORING ENGINE
// ============================================================================
function openSubmitModal() {
    const answered = state.answers.filter(a => a !== null).length;
    const flagged = state.flags.filter(f => f).length;
    const unanswered = 100 - answered;

    document.getElementById("modal-answered").textContent = answered;
    document.getElementById("modal-flagged").textContent = flagged;
    document.getElementById("modal-unanswered").textContent = unanswered;

    document.getElementById("submit-modal").classList.remove("hidden");
}

function closeSubmitModal() {
    document.getElementById("submit-modal").classList.add("hidden");
}

function finishExam() {
    if (state.isFinished) return;
    state.isFinished = true;
    clearInterval(state.timerInterval);
    closeSubmitModal();

    // Calculate time spent
    const elapsedSeconds = TOTAL_DURATION_SECONDS - state.secondsRemaining;
    const elapsedMins = Math.floor(elapsedSeconds / 60);
    const elapsedSecs = elapsedSeconds % 60;

    // Calculate subtest scores
    const subScores = [0, 0, 0, 0];
    QUESTIONS.forEach((q, idx) => {
        if (state.answers[idx] === q.ans) {
            subScores[q.cat]++;
        }
    });

    const totalCorrect = subScores.reduce((a, b) => a + b, 0);
    const pcts = subScores.map(s => Math.round((s / 25) * 100));

    // Weighted Composite Score (30% Analitis, 30% Numerik, 25% Kognitif, 15% B. Inggris)
    // pcts[0] = Kognitif (25%), pcts[1] = Numerik (30%), pcts[2] = Analitis (30%), pcts[3] = B. Inggris (15%)
    const rawPcts = subScores.map(s => (s / 25) * 100);
    const compositeScore = (
        rawPcts[2] * 0.30 +
        rawPcts[1] * 0.30 +
        rawPcts[0] * 0.25 +
        rawPcts[3] * 0.15
    );

    // Estimated UTBK scale (200 - 1000 linear mapping)
    const utbkScale = Math.round(200 + (compositeScore / 100) * 800);

    // Determine Tier Placement
    let tier = {};
    if (compositeScore >= 72) {
        tier = {
            badge: "Tier 1 • Skor Komposit ≥ 72",
            badgeClass: "bg-emerald-100 text-emerald-800",
            title: "Kelas Akselerasi / Intensif Tinggi",
            desc: "Siswa memiliki kesiapan kognitif dan penalaran yang sangat matang. Direkomendasikan masuk kelas dengan tempo cepat, fokus drilling soal HOTS, simulasi manajemen waktu ketat, dan bedah soal jebakan UTBK."
        };
    } else if (compositeScore >= 48) {
        tier = {
            badge: "Tier 2 • Skor Komposit 48 – 71.9",
            badgeClass: "bg-indigo-100 text-indigo-800",
            title: "Kelas Reguler / Penguatan Konsep",
            desc: "Siswa memiliki modal dasar yang cukup baik namun masih membutuhkan konsistensi pada beberapa subtes. Direkomendasikan masuk kelas reguler dengan porsi seimbang antara pemantapan konsep dasar dan latihan soal bertahap."
        };
    } else {
        tier = {
            badge: "Tier 3 • Skor Komposit < 48",
            badgeClass: "bg-amber-100 text-amber-800",
            title: "Kelas Fondasi / Matrikulasi",
            desc: "Siswa memerlukan penguatan fondasi berhitung dasar, pola pikir logis deduktif/induktif, serta strategi pemahaman bacaan panjang sebelum diberikan latihan soal berstandar HOTS UTBK."
        };
    }

    // Determine Dominant Strength Cluster & Subtest Focus
    const quantAnalyticAvg = (rawPcts[1] + rawPcts[2]) / 2;
    const verbalLitAvg = (rawPcts[0] + rawPcts[3]) / 2;
    let cluster = {};

    if (compositeScore < 45 && quantAnalyticAvg < 48 && verbalLitAvg < 48) {
        cluster = {
            badge: "Klaster Pendampingan Menyeluruh",
            title: "Klaster Fundamental",
            desc: "Skor masih merata di tingkat dasar pada seluruh dimensi. Diperlukan pendampingan bertahap (scaffolding) mulai dari teknik membaca efektif, logika silogisme dasar, hingga operasi hitung cepat.",
            focus: ["Penalaran Umum (PU)", "Pengetahuan Kuantitatif (PK)", "PBM & PPU", "Penalaran Matematika (PM)"]
        };
    } else if (quantAnalyticAvg - verbalLitAvg >= 12) {
        cluster = {
            badge: "Dominan Kuantitatif-Analitis",
            title: "Klaster Kuantitatif-Analitis",
            desc: "Siswa unggul dalam logika terstruktur dan pengolahan angka, namun cenderung tertahan pada teks bacaan panjang. Porsi jam belajar perlu difokuskan pada literasi dan pemahaman bacaan.",
            focus: ["Literasi Bahasa Inggris", "Pemahaman Bacaan & Menulis (PBM)", "Pengetahuan & Pemahaman Umum (PPU)"]
        };
    } else if (verbalLitAvg - quantAnalyticAvg >= 12) {
        cluster = {
            badge: "Dominan Verbal-Literasi",
            title: "Klaster Verbal-Literasi",
            desc: "Siswa kuat dalam menyerap informasi teks dan literasi bahasa, tetapi membutuhkan latihan intensif pada pemodelan matematika, aljabar, dan ketelitian numerik.",
            focus: ["Pengetahuan Kuantitatif (PK)", "Penalaran Matematika (PM)", "Penalaran Umum Kuantitatif"]
        };
    } else {
        cluster = {
            badge: "Profil Kognitif Merata",
            title: "Klaster Seimbang (Balanced)",
            desc: "Kemampuan verbal-literasi dan kuantitatif-analitis berkembang proporsional. Strategi belajar dapat diarahkan untuk menaikkan akurasi di subtes yang skornya paling rendah agar mendongkrak skor total UTBK.",
            focus: getLowestSubtestFocus(rawPcts)
        };
    }

    state.diagnosticResult = {
        subScores,
        pcts,
        totalCorrect,
        compositeScore: compositeScore.toFixed(1),
        utbkScale,
        elapsedText: `${elapsedMins} menit ${elapsedSecs} detik`,
        tier,
        cluster
    };

    saveState();
    renderResultScreen();
}

function getLowestSubtestFocus(rawPcts) {
    const labels = [
        "Penalaran Umum & PBM (Kognitif)",
        "Pengetahuan Kuantitatif & PM (Numerik)",
        "Penalaran Logis & Analitik (PU/PPU)",
        "Literasi dalam Bahasa Inggris"
    ];
    const indexed = rawPcts.map((val, idx) => ({ val, label: labels[idx] }));
    indexed.sort((a, b) => a.val - b.val);
    return [indexed[0].label, indexed[1].label];
}

function getCategoryLabel(score) {
    if (score >= 20) return { text: "Sangat Tinggi", cls: "bg-emerald-100 text-emerald-800" };
    if (score >= 15) return { text: "Tinggi", cls: "bg-indigo-100 text-indigo-800" };
    if (score >= 10) return { text: "Sedang", cls: "bg-amber-100 text-amber-800" };
    return { text: "Rendah", cls: "bg-rose-100 text-rose-800" };
}

function renderResultScreen() {
    const res = state.diagnosticResult;

    document.getElementById("exam-screen").classList.add("hidden");
    document.getElementById("exam-screen").classList.remove("flex");
    document.getElementById("result-screen").classList.remove("hidden");

    document.getElementById("res-student-name").textContent = state.student.name;
    document.getElementById("res-student-school").textContent = state.student.school;
    document.getElementById("res-student-target").textContent = `Target: ${state.student.target}`;
    document.getElementById("res-duration").textContent = `Waktu Pengerjaan: ${res.elapsedText}`;

    document.getElementById("res-weighted-score").textContent = res.compositeScore;
    document.getElementById("res-utbk-score").textContent = res.utbkScale;
    document.getElementById("res-total-correct").textContent = res.totalCorrect;

    // Animate bars
    setTimeout(() => {
        for (let i = 0; i < 4; i++) {
            const pct = res.pcts[i];
            const score = res.subScores[i];
            const cat = getCategoryLabel(score);

            document.getElementById(`bar-${i}`).style.width = `${Math.max(pct, 6)}%`;
            document.getElementById(`bar-pct-${i}`).textContent = `${pct}%`;
            document.getElementById(`score-${i}`).textContent = `${score}/25`;

            const catEl = document.getElementById(`cat-${i}`);
            catEl.textContent = cat.text;
            catEl.className = `inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${cat.cls}`;
        }
    }, 100);

    // Tier & Cluster
    const tierBadge = document.getElementById("tier-badge");
    tierBadge.textContent = res.tier.badge;
    tierBadge.className = `px-3 py-1 rounded-full text-xs font-bold ${res.tier.badgeClass}`;
    document.getElementById("tier-title").textContent = res.tier.title;
    document.getElementById("tier-desc").textContent = res.tier.desc;

    document.getElementById("cluster-badge").textContent = res.cluster.badge;
    document.getElementById("cluster-title").textContent = res.cluster.title;
    document.getElementById("cluster-desc").textContent = res.cluster.desc;

    const tagsContainer = document.getElementById("utbk-focus-tags");
    tagsContainer.innerHTML = "";
    res.cluster.focus.forEach(tag => {
        const span = document.createElement("span");
        span.className = "px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-semibold border border-slate-200";
        span.textContent = tag;
        tagsContainer.appendChild(span);
    });

    renderReviewList("all");
    window.scrollTo({ top: 0, behavior: "smooth" });
}

// ============================================================================
// REVIEW & EXPORT UTILITIES
// ============================================================================
function toggleReviewSection() {
    const sec = document.getElementById("review-section");
    const btnText = document.getElementById("toggle-review-text");
    if (sec.classList.contains("hidden")) {
        sec.classList.remove("hidden");
        btnText.textContent = "Sembunyikan Pembahasan";
        sec.scrollIntoView({ behavior: "smooth" });
    } else {
        sec.classList.add("hidden");
        btnText.textContent = "Lihat Pembahasan Lengkap";
    }
}

function filterReview(filterType) {
    document.querySelectorAll(".rev-filter").forEach(btn => {
        btn.className = "rev-filter px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer";
    });
    const activeBtn = document.getElementById(`rev-filter-${filterType}`);
    if (activeBtn) {
        activeBtn.className = "rev-filter px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 text-white cursor-pointer";
    }
    renderReviewList(filterType);
}

function renderReviewList(filterType) {
    const container = document.getElementById("review-list");
    container.innerHTML = "";
    const letters = ["A", "B", "C", "D", "E"];

    QUESTIONS.forEach((q, idx) => {
        const userAns = state.answers[idx];
        const isCorrect = userAns === q.ans;

        if (filterType === "wrong" && isCorrect) return;
        if (["0", "1", "2", "3"].includes(filterType) && String(q.cat) !== filterType) return;

        const subMeta = SUBTEST_META[q.cat];
        const card = document.createElement("div");
        card.className = `p-5 rounded-2xl border ${isCorrect ? "border-emerald-200 bg-emerald-50/20" : "border-rose-200 bg-rose-50/20"} space-y-3`;

        const statusBadge = isCorrect
            ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">Benar</span>`
            : userAns === null
                ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-200 text-slate-700">Tidak Dijawab</span>`
                : `<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800">Salah</span>`;

        let optsHtml = `<div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">`;
        q.opts.forEach((opt, oIdx) => {
            let style = "p-2.5 rounded-xl border border-slate-200 bg-white text-slate-700";
            let tag = "";
            if (oIdx === q.ans) {
                style = "p-2.5 rounded-xl border-2 border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold";
                tag = ` <span class="text-[10px] font-bold text-emerald-700 ml-1">(Kunci)</span>`;
            } else if (oIdx === userAns && userAns !== q.ans) {
                style = "p-2.5 rounded-xl border-2 border-rose-400 bg-rose-50 text-rose-950 font-semibold";
                tag = ` <span class="text-[10px] font-bold text-rose-700 ml-1">(Jawabanmu)</span>`;
            }
            optsHtml += `<div class="${style}"><strong>${letters[oIdx]}.</strong> ${opt}${tag}</div>`;
        });
        optsHtml += `</div>`;

        card.innerHTML = `
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                    <span class="font-extrabold text-slate-900 text-sm">No. ${q.id}</span>
                    <span class="px-2.5 py-0.5 rounded-md text-[11px] font-semibold ${subMeta.badgeClass}">${subMeta.name}</span>
                </div>
                ${statusBadge}
            </div>
            ${q.stimulus ? `<div class="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-600 whitespace-pre-line">${q.stimulus}</div>` : ""}
            <div class="text-sm font-medium text-slate-900 leading-relaxed">${q.q}</div>
            ${optsHtml}
            <div class="p-3.5 rounded-xl bg-slate-100/90 text-xs text-slate-700 leading-relaxed">
                <strong class="text-slate-900">Pembahasan:</strong> ${q.exp}
            </div>
        `;
        container.appendChild(card);
    });
}

function copyResultSummary() {
    const res = state.diagnosticResult;
    const summaryText = [
        `LAPORAN HASIL TES BAKAT SKOLASTIK (TBS) - PERSIAPAN UTBK`,
        `========================================================`,
        `Nama Siswa     : ${state.student.name}`,
        `Asal Sekolah   : ${state.student.school}`,
        `Target Jurusan : ${state.student.target}`,
        `Waktu Selesai  : ${res.elapsedText}`,
        `--------------------------------------------------------`,
        `RINCIAN SKOR 4 KOMPONEN:`,
        `1. Kapasitas Kognitif             : ${res.subScores[0]}/25 (${res.pcts[0]}%) - ${getCategoryLabel(res.subScores[0]).text}`,
        `2. Numerik                        : ${res.subScores[1]}/25 (${res.pcts[1]}%) - ${getCategoryLabel(res.subScores[1]).text}`,
        `3. Analytical & Logical Reasoning : ${res.subScores[2]}/25 (${res.pcts[2]}%) - ${getCategoryLabel(res.subScores[2]).text}`,
        `4. Bahasa Inggris                 : ${res.subScores[3]}/25 (${res.pcts[3]}%) - ${getCategoryLabel(res.subScores[3]).text}`,
        `--------------------------------------------------------`,
        `Total Benar          : ${res.totalCorrect}/100 Soal`,
        `Skor Komposit (0-100): ${res.compositeScore}`,
        `Estimasi Skala UTBK  : ${res.utbkScale}`,
        `Rekomendasi Kelas    : ${res.tier.title}`,
        `Klaster Kekuatan     : ${res.cluster.title}`,
        `Fokus Pendampingan   : ${res.cluster.focus.join(", ")}`
    ].join("\n");

    const textarea = document.createElement("textarea");
    textarea.value = summaryText;
    document.body.appendChild(textarea);
    textarea.select();
    try {
        document.execCommand("copy");
        showToast("Ringkasan hasil berhasil disalin ke clipboard!");
    } catch (err) {
        showToast("Gagal menyalin teks.");
    }
    document.body.removeChild(textarea);
}

function showToast(msg) {
    const toast = document.getElementById("toast");
    document.getElementById("toast-message").textContent = msg;
    toast.classList.remove("translate-y-20", "opacity-0");
    setTimeout(() => {
        toast.classList.add("translate-y-20", "opacity-0");
    }, 3000);
}

// ============================================================================
// RESET & SESSION RESTORATION
// ============================================================================
function openResetModal() {
    document.getElementById("reset-modal").classList.remove("hidden");
}

function closeResetModal() {
    document.getElementById("reset-modal").classList.add("hidden");
}

function confirmResetExam() {
    closeResetModal();
    if (state.timerInterval) {
        clearInterval(state.timerInterval);
        state.timerInterval = null;
    }
    clearState();
    state = createInitialState();

    document.getElementById("exam-screen").classList.add("hidden");
    document.getElementById("exam-screen").classList.remove("flex");
    document.getElementById("result-screen").classList.add("hidden");
    document.getElementById("review-section").classList.add("hidden");
    document.getElementById("toggle-review-text").textContent = "Lihat Pembahasan Lengkap";
    document.getElementById("landing-screen").classList.remove("hidden");
    document.getElementById("form-error").classList.add("hidden");
    document.getElementById("start-form").reset();
    updateTimerDisplay();
    showToast("Sesi tes direset. Silakan mulai tes baru.");
}

function restoreStateIfAvailable() {
    const saved = loadState();
    if (!saved) return;

    state = {
        ...createInitialState(),
        hasStarted: Boolean(saved.hasStarted),
        accessToken: String(saved.accessToken || ""),
        student: {
            name: String(saved.student.name || ""),
            school: String(saved.student.school || ""),
            target: String(saved.student.target || "Umum / Belum Ditentukan")
        },
        currentIndex: Number.isInteger(saved.currentIndex)
            ? Math.min(Math.max(saved.currentIndex, 0), QUESTIONS.length - 1)
            : 0,
        answers: saved.answers,
        flags: saved.flags,
        secondsRemaining: typeof saved.secondsRemaining === "number" && saved.secondsRemaining >= 0
            ? Math.min(saved.secondsRemaining, TOTAL_DURATION_SECONDS)
            : TOTAL_DURATION_SECONDS,
        isFinished: Boolean(saved.isFinished),
        diagnosticResult: saved.diagnosticResult || null
    };

    if (state.isFinished && state.diagnosticResult) {
        document.getElementById("landing-screen").classList.add("hidden");
        renderResultScreen();
        showToast("Laporan hasil tes sebelumnya dipulihkan.");
        return;
    }

    if (state.hasStarted && state.student.name && state.student.school) {
        document.getElementById("header-student-name").textContent = state.student.name;
        document.getElementById("header-student-school").textContent = state.student.school;
        document.getElementById("landing-screen").classList.add("hidden");
        document.getElementById("exam-screen").classList.remove("hidden");
        document.getElementById("exam-screen").classList.add("flex");

        buildNavigationGrids();
        renderQuestion(state.currentIndex);
        startTimer();
        showToast("Progres pengerjaan sebelumnya dipulihkan.");
    }
}

window.addEventListener("beforeunload", saveState);
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
        saveState();
    }
});

restoreStateIfAvailable();
