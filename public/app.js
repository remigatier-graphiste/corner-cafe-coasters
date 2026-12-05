const state = {
  user: null,
  coasters: [],
  inventory: {},
  streak: 0,
  search: "",
  rarity: "all",
  status: "all",
};

const PLACEHOLDER_SRC = "/coasters/placeholder.png";

const el = {
  authBox: document.getElementById("auth-box"),
  playerHud: document.getElementById("player-hud"),
  progressText: document.getElementById("progress-text"),
  progressBar: document.getElementById("progress-bar"),
  streakValue: document.getElementById("streak-value"),
  searchInput: document.getElementById("search-input"),
  rarityFilters: document.getElementById("rarity-filters"),
  statusFilters: document.getElementById("status-filters"),
  statusBanner: document.getElementById("status-banner"),
  coastersGrid: document.getElementById("coasters-grid"),
};

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function resolveCoasterImage(coaster, isRevealed) {
  if (!isRevealed || !coaster || !coaster.image) {
    return PLACEHOLDER_SRC;
  }
  const clean = String(coaster.image).trim();
  if (clean.startsWith("http://") || clean.startsWith("https://") || clean.startsWith("/")) {
    return clean;
  }
  return `/coasters/origins/${clean}`;
}

function getAvatarUrl(user) {
  if (user && user.id && user.avatar) {
    return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=64`;
  }
  return PLACEHOLDER_SRC;
}

function renderAuth() {
  if (!state.user) {
    el.authBox.innerHTML = `
      <a href="/api/auth/login" class="btn btn-discord">Se connecter avec Discord</a>
    `;
    el.playerHud.classList.add("hidden");
    el.statusFilters.classList.add("hidden");
    return;
  }

  el.authBox.innerHTML = `
    <div class="user-chip">
      <img src="${escapeHtml(getAvatarUrl(state.user))}" alt="" class="user-avatar" />
      <span>${escapeHtml(state.user.username)}</span>
    </div>
    <a href="/api/auth/logout" class="btn btn-logout">Déconnexion</a>
  `;

  el.playerHud.classList.remove("hidden");
  el.statusFilters.classList.remove("hidden");
  el.streakValue.textContent = `${state.streak} j`;

  const total = state.coasters.length;
  const ownedCount = state.coasters.filter((c) => (state.inventory[c.id] || 0) > 0).length;
  const pct = total > 0 ? Math.round((ownedCount / total) * 100) : 0;

  el.progressText.textContent = `${ownedCount} / ${total} (${pct} %)`;
  el.progressBar.style.width = `${pct}%`;
}

function renderGrid() {
  const query = state.search.trim().toLowerCase();

  const filtered = state.coasters.filter((coaster) => {
    const qty = state.inventory[coaster.id] || 0;
    const isOwned = Boolean(state.user && qty > 0);

    if (state.rarity !== "all" && coaster.rarity !== state.rarity) {
      return false;
    }

    if (state.user) {
      if (state.status === "owned" && !isOwned) return false;
      if (state.status === "missing" && isOwned) return false;
    }

    if (query) {
      // On permet la recherche par numéro ou rareté, et par nom uniquement si le coaster est obtenu
      const searchableName = isOwned ? coaster.name : "";
      const hay = `${coaster.id} ${searchableName} ${coaster.rarity}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }

    return true;
  });

  if (state.coasters.length === 0) {
    el.statusBanner.textContent = "Aucun coaster enregistré dans le set Origins pour le moment.";
    el.coastersGrid.innerHTML = `
      <div class="empty-state">
        Le catalogue <strong>Origins</strong> est prêt à accueillir tes premiers coasters depuis la base D1.
      </div>
    `;
    return;
  }

  el.statusBanner.textContent = `${filtered.length} coaster${filtered.length > 1 ? "s" : ""} affiché${filtered.length > 1 ? "s" : ""} sur ${state.coasters.length}.`;

  if (filtered.length === 0) {
    el.coastersGrid.innerHTML = `
      <div class="empty-state">Aucun coaster ne correspond à ces filtres.</div>
    `;
    return;
  }

  el.coastersGrid.innerHTML = filtered
    .map((coaster) => {
      const qty = state.inventory[coaster.id] || 0;
      const isOwned = Boolean(state.user && qty > 0);
      const displayName = isOwned ? coaster.name : "???";
      const altText = isOwned ? coaster.name : `Coaster #${coaster.id} non découvert`;
      const imgSrc = resolveCoasterImage(coaster, isOwned);

      return `
        <article class="coaster-card ${isOwned ? "is-owned" : "is-locked"}">
          <div class="coaster-thumb-wrap">
            <img
              src="${escapeHtml(imgSrc)}"
              alt="${escapeHtml(altText)}"
              class="coaster-thumb ${isOwned ? "" : "mystery-thumb"}"
              loading="lazy"
              onerror="this.onerror=null;this.src='${PLACEHOLDER_SRC}';"
            />
            ${isOwned ? `<span class="qty-badge">×${qty}</span>` : `<span class="lock-badge">?</span>`}
          </div>
          <div class="coaster-body">
            <div class="coaster-meta">
              <span>#${escapeHtml(coaster.id)}</span>
              <span class="rarity-tag">${escapeHtml(coaster.rarity || "Standard")}</span>
            </div>
            <h2 class="coaster-name ${isOwned ? "" : "mystery-name"}">${escapeHtml(displayName)}</h2>
          </div>
        </article>
      `;
    })
    .join("");
}

function bindEvents() {
  el.searchInput.addEventListener("input", (e) => {
    state.search = e.target.value;
    renderGrid();
  });

  el.rarityFilters.addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    el.rarityFilters.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
    btn.classList.add("active");
    state.rarity = btn.dataset.rarity || "all";
    renderGrid();
  });

  el.statusFilters.addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    el.statusFilters.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
    btn.classList.add("active");
    state.status = btn.dataset.status || "all";
    renderGrid();
  });
}

async function init() {
  bindEvents();

  try {
    const res = await fetch("/api/collection", { credentials: "same-origin" });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    state.user = data.user || null;
    state.coasters = Array.isArray(data.coasters) ? data.coasters : [];
    state.inventory = data.inventory && typeof data.inventory === "object" ? data.inventory : {};
    state.streak = Number(data.streak) || 0;

    renderAuth();
    renderGrid();
  } catch (err) {
    console.error("Erreur de chargement:", err);
    el.statusBanner.textContent = "Impossible de charger la collection pour le moment.";
    el.coastersGrid.innerHTML = `
      <div class="empty-state">Erreur de chargement des données. Réessaie dans quelques instants.</div>
    `;
  }
}

init();
