import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getFirestore, collection, addDoc, getDocs, deleteDoc, doc, setDoc, getDoc, query, orderBy } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyDV0OSboha0dBh6qEddNAJ5p7AOuRs9Jtg",
    authDomain: "kursova2newssite.firebaseapp.com",
    projectId: "kursova2newssite",
    storageBucket: "kursova2newssite.firebasestorage.app",
    messagingSenderId: "825041275991",
    appId: "1:825041275991:web:8ce5da14dc7fdbd917a712"
};

const app  = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db   = getFirestore(app);



let currentUser    = null;
let userRole       = "guest";
let allNewsCache   = [];
let activeCategory = "all";

const THENEWS_KEY = "7i3IRfm1aNqO0oo8gDeK4gBP3StBydJGvYTaOLGs";



const loginBtn = document.getElementById("loginBtn");
const modal    = document.getElementById("loginModal");
const closeBtn = document.querySelector(".close");

onAuthStateChanged(auth, async (user) => {
    if (user) {
        currentUser = user;
        const snap = await getDoc(doc(db, "users", user.uid));
        userRole = snap.exists() ? snap.data().role : "user";
    } else {
        currentUser = null;
        userRole = "guest";
    }
    applyRole();
    updateCommentsAccess();
    loadComments();
    loadNewsContent();
    initAdminPanel();
    renderNews();
    initAddNews();
    initUserList();
});

function applyRole() {
    if (!loginBtn) return;
    if (userRole === "guest") loginBtn.innerText = "Увійти";
    if (userRole === "user")  loginBtn.innerText = "User";
    if (userRole === "admin") {
        loginBtn.innerText = "Admin";
        if (!document.getElementById("adminLink")) {
            const a = document.createElement("a");
            a.id = "adminLink";
            a.href = "admin.html";
            a.textContent = "⚙️ Адмін";
            a.style.cssText = "color:#6ea3ff; margin-right:10px;";
            loginBtn.insertAdjacentElement("beforebegin", a);
        }
    }
}

if (loginBtn && modal && closeBtn) {
    loginBtn.onclick = () => { modal.style.display = "flex"; };
    closeBtn.onclick = () => { modal.style.display = "none"; };
    window.onclick   = (e) => { if (e.target === modal) modal.style.display = "none"; };

    document.querySelector(".submit-btn").onclick = async () => {
        const login    = document.querySelectorAll(".modal-content input")[0].value.trim();
        const password = document.querySelectorAll(".modal-content input")[1].value.trim();
        if (!login || !password) { alert("Заповни поля"); return; }

        const email = login + "@newshub.com";
        try {
            await signInWithEmailAndPassword(auth, email, password);
            alert("Вхід успішний");
        } catch (e) {
            if (e.code === "auth/invalid-credential" || e.code === "auth/user-not-found") {
                try {
                    const cred = await createUserWithEmailAndPassword(auth, email, password);
                    const role = login === "admin" ? "admin" : "user";
                    await setDoc(doc(db, "users", cred.user.uid), { login, role });
                    alert("Акаунт створено");
                } catch (err) {
                    alert("Помилка: " + err.message);
                    return;
                }
            } else {
                alert("Невірний пароль");
                return;
            }
        }
        modal.style.display = "none";
    };
}


const input  = document.getElementById("commentInput");
const button = document.getElementById("sendComment");
const list   = document.getElementById("commentList");

const urlParams = new URLSearchParams(window.location.search);
const newsId    = urlParams.get("id") ?? "default";
const COMMENTS_COLLECTION = "comments_" + newsId;

function updateCommentsAccess() {
    if (!input || !button) return;
    if (userRole === "guest") {
        input.disabled = true;
        button.disabled = true;
        input.placeholder = "Увійдіть щоб писати коментарі";
    } else {
        input.disabled = false;
        button.disabled = false;
        input.placeholder = "Написати коментар...";
    }
}

async function loadComments() {
    if (!list) return;
    const q        = query(collection(db, COMMENTS_COLLECTION), orderBy("createdAt"));
    const snapshot = await getDocs(q);
    list.innerHTML = "";
    snapshot.forEach(docSnap => {
        const c   = docSnap.data();
        const div = document.createElement("div");
        div.className = "comment";
        div.innerHTML = `<b>${c.author}:</b> ${c.text}`;
        if (userRole === "admin") {
            const btn = document.createElement("button");
            btn.textContent = "✕";
            btn.style.cssText = "margin-left:10px; padding:2px 8px; background:#c0392b; font-size:12px;";
            btn.onclick = async () => {
                await deleteDoc(doc(db, COMMENTS_COLLECTION, docSnap.id));
                loadComments();
            };
            div.appendChild(btn);
        }
        list.appendChild(div);
    });
}

if (button && input && list) {
    button.onclick = async () => {
        const text = input.value.trim();
        if (!text || !currentUser) return;
        const snap     = await getDoc(doc(db, "users", currentUser.uid));
        const userData = snap.exists() ? snap.data() : {};
        if (userData.blocked) { alert("Ваш акаунт заблокований"); return; }
        const author = userData.login || "user";
        await addDoc(collection(db, COMMENTS_COLLECTION), { author, text, createdAt: Date.now() });
        input.value = "";
        loadComments();
    };
}



async function loadNewsContent() {
    if (!document.getElementById("newsTitle")) return;

    if (newsId !== "default") {
        const snap = await getDoc(doc(db, "news", newsId));
        if (snap.exists()) {
            const n = snap.data();
            document.getElementById("newsTitle").textContent    = n.title    || "";
            document.getElementById("newsCategory").textContent = n.category || "";
            document.getElementById("newsText1").textContent    = n.desc     || "";
            document.getElementById("newsText2").textContent    = n.content  || "";
            if (n.image) document.getElementById("newsImage").src = n.image;
        }
        return;
    }

    const snap = await getDoc(doc(db, "newsContent", "default"));
    if (!snap.exists()) return;
    const s = snap.data();
    if (s.title)    document.getElementById("newsTitle").textContent    = s.title;
    if (s.category) document.getElementById("newsCategory").textContent = s.category;
    if (s.text1)    document.getElementById("newsText1").textContent    = s.text1;
    if (s.text2)    document.getElementById("newsText2").textContent    = s.text2;
    if (s.image)    document.getElementById("newsImage").src            = s.image;
}

function initAdminPanel() {
    const adminPanel = document.getElementById("adminPanel");
    const editBtn    = document.getElementById("editBtn");
    const saveBtn    = document.getElementById("saveBtn");
    if (!adminPanel || !editBtn || !saveBtn) return;
    if (userRole !== "admin") return;

    adminPanel.style.display = "block";

    editBtn.onclick = () => {
        ["newsTitle", "newsCategory", "newsText1", "newsText2"].forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            el.contentEditable = "true";
            el.style.outline = "1px dashed #3d6df2";
            el.style.padding = "4px";
        });
        if (!document.getElementById("imageUrlInput")) {
            const img    = document.getElementById("newsImage");
            const input  = document.createElement("input");
            input.id     = "imageUrlInput";
            input.type   = "text";
            input.value  = img.src;
            input.placeholder = "URL картинки";
            input.style.cssText = "width:100%; padding:8px; margin:8px 0; background:#222; border:1px dashed #3d6df2; color:white; border-radius:8px;";
            img.insertAdjacentElement("afterend", input);
        }
        editBtn.style.display = "none";
        saveBtn.style.display = "inline-block";
    };

    saveBtn.onclick = async () => {
        const title    = document.getElementById("newsTitle").textContent;
        const category = document.getElementById("newsCategory").textContent;
        const text1    = document.getElementById("newsText1").textContent;
        const text2    = document.getElementById("newsText2").textContent;
        const imageUrl = document.getElementById("imageUrlInput")?.value;

        if (imageUrl) document.getElementById("newsImage").src = imageUrl;

        ["newsTitle", "newsCategory", "newsText1", "newsText2"].forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            el.contentEditable = "false";
            el.style.outline = "";
            el.style.padding = "";
        });
        document.getElementById("imageUrlInput")?.remove();

        if (newsId !== "default") {
            const snap     = await getDoc(doc(db, "news", newsId));
            const existing = snap.data() || {};
            await setDoc(doc(db, "news", newsId), {
                ...existing, title, category,
                desc: text1, content: text2,
                image: imageUrl || existing.image
            });
        } else {
            await setDoc(doc(db, "newsContent", "default"), { title, category, text1, text2, image: imageUrl });
        }

        editBtn.style.display = "inline-block";
        saveBtn.style.display = "none";
        alert("Збережено!");
    };
}


const addNewsPanel  = document.getElementById("addNewsPanel");
const newsGrid      = document.getElementById("newsGrid");
const searchInput   = document.getElementById("searchInput");

const CURRENTS_KEY = "Ywsb8KDSgwPo7tfcGHiEv-lhaOIlqJBlv6usbfAOgMYKZcQe";

async function renderNews() {
    if (!newsGrid) return;
    newsGrid.querySelectorAll(".dynamic-card").forEach(el => el.remove());

    try {
        const res  = await fetch(`https://api.currentsapi.services/v1/latest-news?apiKey=${CURRENTS_KEY}&language=en&page_size=50`);
        const data = await res.json();
        const apiNews = (data.news || []).map((a, i) => ({
            id:       "news_" + i,
            title:    a.title       || "",
            desc:     a.description || "",
            category: CATEGORY_MAP[a.category?.[0]?.toLowerCase()] || "Новини",
            image:    a.image       || "https://picsum.photos/400/200",
            url:      a.url
        }));

        const snapshot = await getDocs(collection(db, "news"));
        const dbNews = [];
        snapshot.forEach(docSnap => {
            const n = docSnap.data();
            dbNews.push({
                id:       docSnap.id,
                title:    n.title    || "",
                desc:     n.desc     || "",
                category: CATEGORY_MAP[n.category?.toLowerCase()] || n.category || "Новини",
                image:    n.image    || "https://picsum.photos/400/200",
                url:      "news.html?id=" + docSnap.id
            });
        });

        allNewsCache = [...dbNews, ...apiNews];

    } catch (e) {
        console.error("Error:", e);
        allNewsCache = [];
    }

    filterAndRender();
}

const CATEGORY_MAP = {
    "technology":      "Технології",
    "tech":            "Технології",
    "science":         "Наука",
    "sports":          "Спорт",
    "sport":           "Спорт",
    "entertainment":   "Кіно",
    "movies":          "Кіно",
    "gaming":          "Ігри",
    "games":           "Ігри",
    "world":           "Новини",
    "general":         "Новини",
    "news":            "Новини",
    "business":        "Бізнес",
    "health":          "Здоров'я",
    "politics":        "Політика",
};



function filterAndRender() {
    const heroTitle = document.getElementById("heroTitle");
    const heroDesc  = document.getElementById("heroDesc");
    const heroLink  = document.getElementById("heroLink");

    if (heroTitle && allNewsCache.length > 0) {
        const top = allNewsCache[0];
        heroTitle.textContent = top.title;
        heroDesc.textContent  = top.desc;
        if (heroLink) heroLink.href = top.url || "#";

        const hero = document.getElementById("heroSection");
        if (hero && top.image) {
            hero.style.backgroundImage    = `linear-gradient(rgba(0,0,0,0.6), rgba(0,0,0,0.8)), url('${top.image}')`;
            hero.style.backgroundSize     = "cover";
            hero.style.backgroundPosition = "center";
        }
    }
    if (!newsGrid) return;
    newsGrid.querySelectorAll(".dynamic-card").forEach(el => el.remove());
    newsGrid.querySelector("#noResults")?.remove();

    const q = searchInput ? searchInput.value.trim().toLowerCase() : "";

    let results = allNewsCache.filter(n => {
        const matchSearch   = !q || n.title.toLowerCase().includes(q) || n.desc.toLowerCase().includes(q);
        const matchCategory = activeCategory === "all" || n.category === activeCategory;
        return matchSearch && matchCategory;
    });

    if (results.length === 0) {
        const empty = document.createElement("p");
        empty.id = "noResults";
        empty.textContent = "Нічого не знайдено";
        empty.style.cssText = "color:#aaa; padding:20px;";
        newsGrid.appendChild (empty, addNewsPanel);
        return;
    }

    results.forEach(news => {
        const a = document.createElement("a");
        a.className = "news-card dynamic-card";
        a.href      = news.url || "#";
        a.target    = news.url?.startsWith("news.html") ? "_self" : "_blank";
        a.innerHTML = `
        <img src="${news.image}" alt="news" onerror="this.src='https://picsum.photos/400/200'">
        <div class="news-content">
            <span class="category">${news.category}</span>
            <h3>${news.title}</h3>
            <p>${news.desc}</p>
            ${userRole === "admin" && news.url?.startsWith("news.html") ? `<button class="delete-news-btn" style="background:#c0392b; margin-top:10px;">Видалити</button>` : ""}
        </div>
    `;
        if (userRole === "admin" && news.url?.startsWith("news.html")) {
            a.querySelector(".delete-news-btn").onclick = async (e) => {
                e.preventDefault();
                await deleteDoc(doc(db, "news", news.id));
                renderNews();
            };
        }
        newsGrid.appendChild(a);
    });
}

if (searchInput) {
    searchInput.oninput = () => filterAndRender();
}





const categoriesBtn = document.getElementById("categoriesBtn");
const dropdownMenu  = document.getElementById("dropdownMenu");

if (categoriesBtn && dropdownMenu) {
    categoriesBtn.onclick = (e) => {
        e.preventDefault();
        categoriesBtn.closest(".nav-dropdown").classList.toggle("open");
    };
    document.addEventListener("click", (e) => {
        if (!e.target.closest(".nav-dropdown"))
            document.querySelectorAll(".nav-dropdown").forEach(d => d.classList.remove("open"));
    });
    dropdownMenu.querySelectorAll("a").forEach(link => {
        link.onclick = (e) => {
            e.preventDefault();
            activeCategory = link.dataset.category;
            dropdownMenu.querySelectorAll("a").forEach(l => l.classList.remove("active-category"));
            link.classList.add("active-category");
            categoriesBtn.closest(".nav-dropdown").classList.remove("open");
            filterAndRender();
        };
    });
}

function initAddNews() {
    const addNewsBtn    = document.getElementById("addNewsBtn");
    const addNewsForm   = document.getElementById("addNewsForm");
    const saveNewsBtn   = document.getElementById("saveNewsBtn");
    const cancelNewsBtn = document.getElementById("cancelNewsBtn");
    if (!addNewsPanel || !addNewsBtn) return;
    if (userRole !== "admin") return;

    addNewsPanel.style.display = "block";

    addNewsBtn.onclick    = () => { addNewsForm.style.display = "flex"; addNewsBtn.style.display = "none"; };
    cancelNewsBtn.onclick = () => { addNewsForm.style.display = "none"; addNewsBtn.style.display = "block"; };

    saveNewsBtn.onclick = async () => {
        const title    = document.getElementById("newTitle").value.trim();
        const category = document.getElementById("newCategory").value.trim();
        const desc     = document.getElementById("newDesc").value.trim();
        const image    = document.getElementById("newImage").value.trim();
        if (!title || !category || !desc) { alert("Заповни хоча б заголовок, категорію та опис"); return; }
        await addDoc(collection(db, "news"), { title, category, desc, image, createdAt: Date.now() });
        ["newTitle", "newCategory", "newDesc", "newImage"].forEach(id => { document.getElementById(id).value = ""; });
        addNewsForm.style.display = "none";
        addNewsBtn.style.display  = "block";
        renderNews();
    };
}





async function initUserList() {
    const userList   = document.getElementById("userList");
    const adminError = document.getElementById("adminError");
    if (!userList) return;
    if (userRole !== "admin") { if (adminError) adminError.style.display = "block"; return; }

    const snapshot = await getDocs(collection(db, "users"));
    userList.innerHTML = "";

    snapshot.forEach(docSnap => {
        const u = docSnap.data();
        if (u.role === "admin") return;

        const div = document.createElement("div");
        div.style.cssText = "background:#1a1a1a; padding:15px 20px; border-radius:12px; margin:10px 0; display:flex; justify-content:space-between; align-items:center;";
        const status = u.blocked
            ? "<span style='color:#c0392b;'>🔴 Заблокований</span>"
            : "<span style='color:#27ae60;'>🟢 Активний</span>";
        div.innerHTML = `
            <div><b>${u.login}</b><span style="margin-left:15px; color:#aaa;">${status}</span></div>
            <div style="display:flex; gap:10px;">
                <button style="background:#c0392b;" data-action="block">${u.blocked ? "Розблокувати" : "Заблокувати"}</button>
                <button style="background:#555;" data-action="delete">Видалити</button>
            </div>
        `;
        div.querySelector("[data-action='block']").onclick = async () => {
            await setDoc(doc(db, "users", docSnap.id), { ...u, blocked: !u.blocked });
            initUserList();
        };
        div.querySelector("[data-action='delete']").onclick = async () => {
            if (!confirm(`Видалити ${u.login}?`)) return;
            await deleteDoc(doc(db, "users", docSnap.id));
            initUserList();
        };
        userList.appendChild(div);
    });
}

if (newsGrid) renderNews();