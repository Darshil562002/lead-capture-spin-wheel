/**
 * Lead-capture Spin the Wheel
 * Main application entry point.
 *
 * Environment variables required (copy .env.example → .env):
 *   VITE_SUPABASE_URL      — your Supabase project URL
 *   VITE_SUPABASE_ANON_KEY — your Supabase anon/public key (safe to expose in browser)
 *
 * NEVER put the Supabase service_role key here or anywhere browser-visible.
 */

import { createClient } from "@supabase/supabase-js";
import { inject } from "@vercel/analytics";
import { injectSpeedInsights } from "@vercel/speed-insights";

// ---------------------------------------------------------------------------
// Vercel Analytics & Speed Insights
// ---------------------------------------------------------------------------

inject();
injectSpeedInsights();

// ---------------------------------------------------------------------------
// Supabase client
// ---------------------------------------------------------------------------

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? "";
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY ?? "";

const supabaseConfigured =
  SUPABASE_URL.startsWith("https://") &&
  SUPABASE_URL.length > 20 &&
  SUPABASE_ANON_KEY.length > 30;

const supabase = supabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

// ---------------------------------------------------------------------------
// Rewards (must match supabase-schema.sql consume_spin order exactly)
// ---------------------------------------------------------------------------

const REWARDS = [
  "Win a Free SOP",
  "FREE Profile Evaluation",
  "FREE University Shortlisting",
  "FREE IELTS Coaching",
  "FREE Scholarship Guidance",
  "Priority Counselling Slot",
];

// ---------------------------------------------------------------------------
// DOM references
// ---------------------------------------------------------------------------

const leadForm        = document.getElementById("leadForm");
const formStatus      = document.getElementById("formStatus");
const registerBtn     = document.getElementById("registerBtn");
const registeredState = document.getElementById("registeredState");
const spinBtn         = document.getElementById("spinBtn");
const spinStatus      = document.getElementById("spinStatus");
const spinStatusBox   = document.getElementById("spinStatusBox");
const wheelInstruction = document.getElementById("wheelInstruction");
const wheelElement    = document.getElementById("wheelElement");
const rewardModal     = document.getElementById("rewardModal");
const rewardText      = document.getElementById("rewardText");
const closeModalBtn   = document.getElementById("closeModal");

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let spinToken  = localStorage.getItem("spin_token") || "";
let isSpinning = false;

// ---------------------------------------------------------------------------
// Utility helpers
// ---------------------------------------------------------------------------

function showStatus(el, type, message) {
  el.className = `status show ${type}`;
  el.innerHTML = message;
}

function clearStatus(el) {
  el.className = "status";
  el.innerHTML = "";
}

function normalizePhone(phone) {
  // Strip all non-digits then take last 10 digits
  return phone.replace(/\D/g, "").slice(-10);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// ---------------------------------------------------------------------------
// UI state helpers
// ---------------------------------------------------------------------------

function setRegisteredUI() {
  registeredState.classList.remove("hidden");
  leadForm.classList.add("hidden");
  spinBtn.disabled = false;
  spinStatus.textContent = "1 spin credit available";
  wheelInstruction.textContent = "Your spin is ready. Tap the button once.";
}

function setUsedUI(reward) {
  leadForm.classList.add("hidden");
  registeredState.classList.remove("hidden");

  const statusEl = registeredState.querySelector(".status");
  statusEl.className = "status info show";
  statusEl.innerHTML = `This registration has already used its spin. Reward: <strong>${escapeHtml(reward)}</strong>.`;

  spinBtn.disabled = true;
  spinStatus.textContent = "Spin already used";
  wheelInstruction.textContent = "This registration has already received its reward.";
}

// ---------------------------------------------------------------------------
// Modal
// ---------------------------------------------------------------------------

function openModal(reward) {
  rewardText.textContent = reward;
  rewardModal.classList.remove("hidden");
  document.body.classList.add("modal-open");
  closeModalBtn.focus();
}

function closeRewardModal() {
  rewardModal.classList.add("hidden");
  document.body.classList.remove("modal-open");
}

closeModalBtn.addEventListener("click", closeRewardModal);
rewardModal.addEventListener("click", (e) => {
  if (e.target === rewardModal) closeRewardModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !rewardModal.classList.contains("hidden")) {
    closeRewardModal();
  }
});

// ---------------------------------------------------------------------------
// Restore existing spin on page load
// Bug fix: get_spin_status returns an array row — use data[0]
// ---------------------------------------------------------------------------

async function restoreExistingSpin() {
  if (!supabase) {
    // Show a visible warning so developers know credentials are missing
    showStatus(
      formStatus,
      "error",
      "⚠️ Supabase is not configured. Copy <code>.env.example</code> → <code>.env</code> and add your project URL and anon key, then restart the dev server."
    );
    return;
  }

  if (!spinToken) return;

  const { data, error } = await supabase.rpc("get_spin_status", {
    p_spin_token: spinToken,
  });

  if (error || !data || !data.length) {
    // Token not found — clear stale local storage
    localStorage.removeItem("spin_token");
    spinToken = "";
    return;
  }

  // FIX: RPC returns table → JS client wraps rows in an array
  const row = data[0];

  if (!row.found) {
    localStorage.removeItem("spin_token");
    spinToken = "";
    return;
  }

  if (row.used) {
    setUsedUI(row.reward || "Reward already issued");
  } else {
    setRegisteredUI();
  }
}

// ---------------------------------------------------------------------------
// Registration
// Bug fix: register_spin returns an array row — use data[0]
// ---------------------------------------------------------------------------

leadForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!supabase) {
    showStatus(
      formStatus,
      "error",
      "Supabase is not configured. Add your project URL and anon key to <code>.env</code> and restart the dev server."
    );
    return;
  }

  registerBtn.disabled = true;
  showStatus(formStatus, "info", "Registering your spin credit…");

  const rawPhone = document.getElementById("phone").value;
  const phone    = normalizePhone(rawPhone);

  if (phone.length !== 10) {
    showStatus(formStatus, "error", "Please enter a valid 10-digit Indian mobile number.");
    registerBtn.disabled = false;
    return;
  }

  const payload = {
    p_name:        document.getElementById("name").value.trim(),
    p_email:       document.getElementById("email").value.trim().toLowerCase(),
    p_phone:       phone,
    p_study_level: document.getElementById("study_level").value,
    p_intake:      document.getElementById("intake").value,
  };

  const { data, error } = await supabase.rpc("register_spin", payload);

  if (error) {
    const msg = (error.message || "").toLowerCase();
    if (msg.includes("already registered")) {
      showStatus(
        formStatus,
        "error",
        "This email address or phone number is already registered for this promotion. Please use the original registration."
      );
    } else if (msg.includes("invalid phone")) {
      showStatus(formStatus, "error", "Please enter a valid 10-digit mobile number.");
    } else if (msg.includes("invalid email")) {
      showStatus(formStatus, "error", "Please enter a valid email address.");
    } else {
      showStatus(
        formStatus,
        "error",
        `Registration could not be completed (${escapeHtml(error.message)}). Please try again.`
      );
    }
    registerBtn.disabled = false;
    return;
  }

  // FIX: RPC returns table → JS client wraps rows in an array
  if (!data || !data.length || !data[0].spin_token) {
    showStatus(
      formStatus,
      "error",
      "Unexpected response from server. Please refresh and try again."
    );
    registerBtn.disabled = false;
    return;
  }

  spinToken = data[0].spin_token;
  localStorage.setItem("spin_token", spinToken);

  showStatus(formStatus, "success", "Registration complete. Your one spin credit is ready.");
  setRegisteredUI();
  document.getElementById("wheel").scrollIntoView({ behavior: "smooth", block: "start" });
});

// ---------------------------------------------------------------------------
// Spin
// Bug fix: wheel rotation formula corrected for conic-gradient starting at -30deg
// ---------------------------------------------------------------------------

spinBtn.addEventListener("click", async () => {
  if (!supabase || !spinToken || isSpinning || spinBtn.disabled) return;

  isSpinning = true;
  spinBtn.disabled = true;
  showStatus(spinStatusBox, "info", "Your reward is being selected…");

  const { data, error } = await supabase.rpc("consume_spin", {
    p_spin_token: spinToken,
  });

  if (error || !data || !data.length || !data[0].success) {
    const errMsg = error ? error.message : "No data returned";
    showStatus(
      spinStatusBox,
      "error",
      `The spin could not be completed (${escapeHtml(errMsg)}). Please contact the organiser.`
    );
    spinBtn.disabled = false;
    isSpinning = false;
    return;
  }

  // FIX: RPC returns table → JS client wraps rows in an array
  const row = data[0];
  const rewardIndex = Number(row.reward_index);

  /**
   * Wheel rotation math:
   *
   * The conic-gradient is defined with `from -30deg`, so segments sit at:
   *   segment 0: -30° → +30°  (center at   0° = 12 o'clock / top)
   *   segment 1:  30° →  90°  (center at  60°)
   *   segment 2:  90° → 150°  (center at 120°)
   *   segment i center = i × 60°  (measured clockwise from top)
   *
   * The pointer is fixed at the top (0°).
   * CSS transform:rotate(R deg) moves every point on the wheel CLOCKWISE by R°.
   * A point originally at angle A° will be at (A + R)° after the rotation.
   * To bring segment i (center at A = i×60°) under the pointer (0°):
   *   A + R ≡ 0  (mod 360)
   *   R = 360 - A   (for A > 0),   R = 0  (for A = 0)
   *
   * We add 7 full spins (7 × 360) for visual drama.
   */
  const segmentCenter = rewardIndex * 60; // degrees clockwise from top
  const landAt        = segmentCenter === 0 ? 0 : 360 - segmentCenter;
  const finalRotation = 360 * 7 + landAt;

  wheelElement.style.transform = `rotate(${finalRotation}deg)`;

  // Wait for the CSS transition (5.8s) + small buffer
  setTimeout(() => {
    clearStatus(spinStatusBox);
    showStatus(
      spinStatusBox,
      "success",
      `Reward unlocked: <strong>${escapeHtml(row.reward)}</strong>`
    );
    setUsedUI(row.reward);
    openModal(row.reward);
    isSpinning = false;
  }, 6100);
});

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

restoreExistingSpin();
