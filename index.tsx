/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { GoogleGenAI, Chat, type Content, Type } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

type NPC = { name: string; description: string; gender: 'nam' | 'nữ' | 'khác' };

type WorldData = {
    details: Record<string, string>;
    npcs: NPC[];
};

type GameState = {
  phase: 'START_SCREEN' | 'WORLD_CREATION_METHOD' | 'WORLD_SUGGESTIONS' | 'CHARACTER_CREATION_METHOD' | 'CHARACTER_FORM' | 'CHARACTER_SUGGESTIONS' | 'GAMEPLAY';
  world: WorldData;
  character: Record<string, string>;
  history: Content[];
  ttsEnabled: boolean;
  suggestions: WorldData[];
  characterSuggestions: Record<string, string>[];
  loadingMessage: string;
  npcColors: Record<string, string>;
  savedAt?: string;
};

// Chat object is now transient and not part of the savable state
let chat: Chat | null = null;
// Audio context and buffer for sound effects
let audioContext: AudioContext | null = null;
let clickBuffer: AudioBuffer | null = null;
// Voice cache for TTS
let voices: SpeechSynthesisVoice[] = [];


const state: GameState = {
  phase: 'START_SCREEN',
  world: { details: {}, npcs: [] },
  character: {},
  history: [],
  ttsEnabled: true, // TTS is now on by default
  suggestions: [],
  characterSuggestions: [],
  loadingMessage: '',
  npcColors: {},
};

const root = document.getElementById('root')!;

// --- Core Rendering ---
function render() {
  root.innerHTML = ''; // Clear previous content

  if (state.loadingMessage) {
    renderLoading(state.loadingMessage);
    return;
  }
  
  const header = document.createElement('h1');
  header.textContent = 'Mô Phỏng Vạn Giới Plus';
  root.appendChild(header);

  switch (state.phase) {
    case 'START_SCREEN':
      renderStartScreen();
      break;
    case 'WORLD_CREATION_METHOD':
      renderWorldCreationMethod();
      break;
    case 'WORLD_SUGGESTIONS':
      renderWorldSuggestions();
      break;
    case 'CHARACTER_CREATION_METHOD':
      renderCharacterCreationMethod();
      break;
    case 'CHARACTER_FORM':
      renderCharacterForm();
      break;
    case 'CHARACTER_SUGGESTIONS':
        renderCharacterSuggestions();
        break;
    case 'GAMEPLAY':
      renderGameplay();
      break;
  }
}

function renderLoading(message: string) {
    const loadingContainer = document.createElement('div');
    loadingContainer.className = 'loading-overlay';

    const spinner = document.createElement('div');
    spinner.className = 'spinner';

    const loadingText = document.createElement('p');
    loadingText.textContent = message;

    loadingContainer.appendChild(spinner);
    loadingContainer.appendChild(loadingText);
    root.appendChild(loadingContainer);
}

function renderStartScreen() {
    const intro = document.createElement('p');
    intro.className = 'intro';
    intro.textContent = 'Định hình thế giới, tạo nên huyền thoại của riêng bạn.';
    root.appendChild(intro);

    const menu = document.createElement('div');
    menu.className = 'start-menu';

    const startButton = document.createElement('button');
    startButton.textContent = 'Cuộc Phiêu Lưu Mới';
    startButton.onclick = () => {
        state.phase = 'WORLD_CREATION_METHOD';
        render();
    };

    const loadButton = document.createElement('button');
    loadButton.textContent = 'Tải Lại Cuộc Chơi';
    loadButton.className = 'button-secondary';
    loadButton.onclick = loadGame;

    const updateButton = document.createElement('button');
    updateButton.textContent = 'Kiểm tra cập nhật';
    updateButton.className = 'update-check-button';
    updateButton.onclick = showUpdateInfo;

    menu.appendChild(startButton);
    menu.appendChild(loadButton);
    menu.appendChild(updateButton);
    root.appendChild(menu);
}

function renderWorldCreationMethod() {
    const container = document.createElement('div');
    container.className = 'form-wrapper';

    const title = document.createElement('h2');
    title.textContent = 'Chọn Cách Tạo Thế Giới';
    title.className = 'form-title';
    container.appendChild(title);

    const suggestionButton = document.createElement('button');
    suggestionButton.textContent = 'Để AI Gợi Ý';
    suggestionButton.onclick = getWorldSuggestions;
    container.appendChild(suggestionButton);

    const divider = document.createElement('p');
    divider.className = 'divider';
    divider.textContent = 'HOẶC';
    container.appendChild(divider);

    const ideaForm = document.createElement('form');
    ideaForm.className = 'idea-form';
    const ideaLabel = document.createElement('label');
    ideaLabel.textContent = 'Nhập ý tưởng chính của bạn:';
    ideaLabel.htmlFor = 'world-idea';
    
    const ideaTextarea = document.createElement('textarea');
    ideaTextarea.id = 'world-idea';
    ideaTextarea.placeholder = 'Ví dụ: một vương quốc steampunk nơi phép thuật được khai thác từ các tinh thể bay lơ lửng...';
    
    const ideaSubmitButton = document.createElement('button');
    ideaSubmitButton.type = 'submit';
    ideaSubmitButton.textContent = 'AI Phát Triển Thế Giới';

    ideaForm.appendChild(ideaLabel);
    ideaForm.appendChild(ideaTextarea);
    ideaForm.appendChild(ideaSubmitButton);
    ideaForm.onsubmit = (e) => {
        e.preventDefault();
        const idea = ideaTextarea.value.trim();
        if(idea) {
            createWorldFromIdea(idea);
        } else {
            alert('Vui lòng nhập ý tưởng của bạn.');
        }
    }
    container.appendChild(ideaForm);

    const backButton = document.createElement('button');
    backButton.textContent = 'Quay lại';
    backButton.className = 'button-secondary';
    backButton.style.marginTop = '1rem';
    backButton.onclick = () => {
        state.phase = 'START_SCREEN';
        render();
    };
    container.appendChild(backButton);

    root.appendChild(container);
}

function renderWorldSuggestions() {
    const container = document.createElement('div');
    container.className = 'suggestions-container';

    const title = document.createElement('h2');
    title.textContent = 'Gợi Ý Thế Giới Từ AI';
    title.className = 'form-title';
    container.appendChild(title);
    
    state.suggestions.forEach((suggestion) => {
        const card = document.createElement('div');
        card.className = 'suggestion-card';
        card.innerHTML = `
            <h3>${suggestion.details.genre}</h3>
            <p><strong>Quy mô:</strong> ${suggestion.details.scale}</p>
            <p><strong>Luật lệ:</strong> ${suggestion.details.rules}</p>
            <p><strong>Mức độ nguy hiểm:</strong> ${suggestion.details.danger}</p>
            <p><strong>NPC khởi đầu:</strong> ${suggestion.npcs.map(n => n.name).join(', ')}</p>
        `;
        const chooseButton = document.createElement('button');
        chooseButton.textContent = 'Chọn Thế Giới Này';
        chooseButton.onclick = () => {
            state.world = suggestion;
            state.world.npcs.forEach(npc => getNpcColor(npc.name));
            state.phase = 'CHARACTER_CREATION_METHOD';
            state.suggestions = [];
            render();
        };
        card.appendChild(chooseButton);
        container.appendChild(card);
    });

    const buttonGroup = document.createElement('div');
    buttonGroup.className = 'suggestion-controls';

    const tryAgainButton = document.createElement('button');
    tryAgainButton.textContent = 'Tạo Gợi Ý Khác';
    tryAgainButton.onclick = getWorldSuggestions;
    
    const backButton = document.createElement('button');
    backButton.textContent = 'Quay Lại';
    backButton.className = 'button-secondary';
    backButton.onclick = () => {
        state.phase = 'WORLD_CREATION_METHOD';
        state.suggestions = [];
        render();
    };

    buttonGroup.appendChild(tryAgainButton);
    buttonGroup.appendChild(backButton);
    container.appendChild(buttonGroup);

    root.appendChild(container);
}

function renderCharacterCreationMethod() {
    const container = document.createElement('div');
    container.className = 'form-wrapper';

    const title = document.createElement('h2');
    title.textContent = 'Tạo Nhân Vật Chính';
    title.className = 'form-title';
    container.appendChild(title);

    const suggestionButton = document.createElement('button');
    suggestionButton.textContent = 'Để AI Gợi Ý Nhân Vật';
    suggestionButton.onclick = getCharacterConceptSuggestions;
    container.appendChild(suggestionButton);

    const divider = document.createElement('p');
    divider.className = 'divider';
    divider.textContent = 'HOẶC';
    container.appendChild(divider);

    const manualButton = document.createElement('button');
    manualButton.textContent = 'Tự Tạo Nhân Vật';
    manualButton.className = 'button-secondary';
    manualButton.onclick = () => {
        state.phase = 'CHARACTER_FORM';
        render();
    };
    container.appendChild(manualButton);

    const backButton = document.createElement('button');
    backButton.textContent = 'Quay lại';
    backButton.className = 'button-secondary';
    backButton.style.marginTop = '1rem';
    backButton.onclick = () => {
        state.phase = 'WORLD_CREATION_METHOD';
        render();
    };
    container.appendChild(backButton);

    root.appendChild(container);
}

function renderCharacterSuggestions() {
    const container = document.createElement('div');
    container.className = 'suggestions-container';

    const title = document.createElement('h2');
    title.textContent = 'Gợi Ý Nhân Vật Từ AI';
    title.className = 'form-title';
    container.appendChild(title);
    
    state.characterSuggestions.forEach((suggestion) => {
        const card = document.createElement('div');
        card.className = 'suggestion-card character-card';
        card.innerHTML = `
            <h3>${suggestion.name}, ${suggestion.age} tuổi</h3>
            <p><strong>Giới tính:</strong> ${suggestion.gender}</p>
            <p><strong>Xuất thân:</strong> ${suggestion.background}</p>
            <p><strong>Năng lực:</strong> ${suggestion.abilities}</p>
            <p><strong>Tính cách:</strong> ${suggestion.personality}</p>
            <p><strong>Thiên phú:</strong> ${suggestion.cheat}</p>
        `;
        const chooseButton = document.createElement('button');
        chooseButton.textContent = 'Chọn Nhân Vật Này';
        chooseButton.onclick = () => {
            state.character = suggestion;
            state.phase = 'GAMEPLAY';
            state.characterSuggestions = [];
            render();
            startGame();
        };
        card.appendChild(chooseButton);
        container.appendChild(card);
    });

    const buttonGroup = document.createElement('div');
    buttonGroup.className = 'suggestion-controls';

    const tryAgainButton = document.createElement('button');
    tryAgainButton.textContent = 'Tạo Gợi Ý Khác';
    tryAgainButton.onclick = getCharacterConceptSuggestions;
    
    const backButton = document.createElement('button');
    backButton.textContent = 'Quay Lại';
    backButton.className = 'button-secondary';
    backButton.onclick = () => {
        state.phase = 'CHARACTER_CREATION_METHOD';
        state.characterSuggestions = [];
        render();
    };

    buttonGroup.appendChild(tryAgainButton);
    buttonGroup.appendChild(backButton);
    container.appendChild(buttonGroup);

    root.appendChild(container);
}


// --- Form & UI Component Creation ---
function createForm(id: string, fields: {id: string; label: string; type: 'text' | 'textarea'}[], buttonText: string, onSubmit: (data: Record<string, string>) => void, initialData?: Record<string, string>) {
    const form = document.createElement('form');
    form.className = 'form-wrapper';
    form.id = id;

    const formSection = document.createElement('div');
    formSection.className = 'form-section';

    fields.forEach(field => {
        const group = document.createElement('div');
        group.className = 'form-group';
        
        const label = document.createElement('label');
        label.setAttribute('for', field.id);
        label.textContent = field.label;
        
        const input = document.createElement(field.type === 'textarea' ? 'textarea' : 'input');
        if (input instanceof HTMLInputElement) {
            input.type = 'text';
        }
        input.id = field.id;
        input.name = field.id;
        input.required = true;
        if (initialData && initialData[field.id]) {
            input.value = initialData[field.id];
        }

        group.appendChild(label);
        group.appendChild(input);
        formSection.appendChild(group);
    });

    const button = document.createElement('button');
    button.type = 'submit';
    button.textContent = buttonText;

    form.appendChild(formSection);
    form.appendChild(button);

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const formData = new FormData(form);
        const data: Record<string, string> = {};
        let isValid = true;
        for (const [key, value] of formData.entries()) {
            if (!value) isValid = false;
            data[key] = value as string;
        }

        if (isValid) {
            onSubmit(data);
        } else {
            alert('Vui lòng điền đầy đủ tất cả các trường.');
        }
    });

    return form;
}

function renderCharacterForm() {
  const fields = [
    { id: 'name', label: 'Tên nhân vật', type: 'text' as const },
    { id: 'age', label: 'Tuổi', type: 'text' as const },
    { id: 'gender', label: 'Giới tính (nam/nữ/khác)', type: 'text' as const },
    { id: 'background', label: 'Ngoại hình & Xuất thân', type: 'textarea' as const },
    { id: 'abilities', label: 'Năng lực ban đầu', type: 'textarea' as const },
    { id: 'personality', label: 'Tính cách', type: 'textarea' as const },
    { id: 'cheat', label: 'Hệ thống / Thiên phú', type: 'textarea' as const },
  ];

  const title = document.createElement('h2');
  title.textContent = 'Tạo Nhân Vật Của Bạn';
  title.className = 'form-title';

  const form = createForm('character-form', fields, 'Bắt Đầu Phiêu Lưu', (data) => {
    state.character = data;
    state.phase = 'GAMEPLAY';
    render();
    startGame();
  });
  root.appendChild(title);
  root.appendChild(form);
}

function renderGameplay() {
  const gameView = document.createElement('div');
  gameView.id = 'game-view';
  
  const controls = document.createElement('div');
  controls.className = 'game-controls';

  const saveButton = document.createElement('button');
  saveButton.textContent = 'Lưu Game';
  saveButton.className = 'button-secondary';
  saveButton.onclick = saveGame;

  const ttsButton = document.createElement('button');
  ttsButton.id = 'tts-toggle';
  ttsButton.textContent = state.ttsEnabled ? 'Tắt Giọng Đọc' : 'Bật Giọng Đọc';
  ttsButton.className = 'button-secondary';
  ttsButton.onclick = toggleTTS;

  controls.appendChild(saveButton);
  controls.appendChild(ttsButton);

  const storyLog = document.createElement('div');
  storyLog.id = 'story-log';

  const inputForm = document.createElement('form');
  inputForm.id = 'game-input-form';
  inputForm.addEventListener('submit', handlePlayerAction);

  const input = document.createElement('input');
  input.type = 'text';
  input.id = 'game-input';
  input.placeholder = 'Hành động của bạn là gì?';
  input.autocomplete = 'off';

  const button = document.createElement('button');
  button.type = 'submit';
  button.id = 'submit-action';
  button.textContent = 'Gửi';

  inputForm.appendChild(input);
  inputForm.appendChild(button);
  
  gameView.appendChild(controls);
  gameView.appendChild(storyLog);
  gameView.appendChild(inputForm);
  root.appendChild(gameView);
  updateTTSButton();
}

// --- Game Logic & AI Interaction ---
const worldSchema = {
    type: Type.OBJECT,
    properties: {
        details: {
            type: Type.OBJECT,
            properties: {
                genre: { type: Type.STRING },
                scale: { type: Type.STRING },
                rules: { type: Type.STRING },
                danger: { type: Type.STRING },
            },
            required: ["genre", "scale", "rules", "danger"],
        },
        npcs: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    name: { type: Type.STRING },
                    description: { type: Type.STRING },
                    gender: { type: Type.STRING, enum: ["nam", "nữ", "khác"] }
                },
                required: ["name", "description", "gender"]
            }
        }
    },
    required: ["details", "npcs"]
};

async function getWorldSuggestions() {
    state.loadingMessage = 'AI đang sáng tạo vài thế giới cho bạn...';
    render();

    try {
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: "Bạn là một trợ lý sáng tạo. Hãy tạo ra 3 ý tưởng thế giới độc đáo. Với mỗi thế giới, cung cấp 'details' (thể loại, quy mô, luật lệ, mức độ nguy hiểm) và một mảng 'npcs' chứa 2-3 NPC khởi đầu (tên, mô tả ngắn, và giới tính 'nam' hoặc 'nữ'). CHỈ trả lời bằng một đối tượng JSON. Phản hồi phải bằng tiếng Việt.",
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: worldSchema,
                },
            },
        });

        const suggestions = JSON.parse(response.text);
        state.suggestions = suggestions;
        state.phase = 'WORLD_SUGGESTIONS';
    } catch (error) {
        console.error("Lỗi khi lấy gợi ý thế giới:", error);
        alert("Đã có lỗi xảy ra khi lấy gợi ý. Vui lòng thử lại.");
        state.phase = 'WORLD_CREATION_METHOD';
    } finally {
        state.loadingMessage = '';
        render();
    }
}

async function createWorldFromIdea(idea: string) {
    state.loadingMessage = 'AI đang phát triển thế giới từ ý tưởng của bạn...';
    render();

    try {
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: `Bạn là một người xây dựng thế giới. Dựa trên ý tưởng: "${idea}", hãy mở rộng nó thành một thế giới hoàn chỉnh. Cung cấp 'details' (thể loại, quy mô, luật lệ, mức độ nguy hiểm) và một mảng 'npcs' chứa 2-3 NPC khởi đầu phù hợp (tên, mô tả ngắn, và giới tính 'nam' hoặc 'nữ'). CHỈ trả lời bằng một đối tượng JSON. Phản hồi phải bằng tiếng Việt.`,
            config: {
                responseMimeType: "application/json",
                responseSchema: worldSchema,
            },
        });
        const worldData = JSON.parse(response.text);
        state.world = worldData;
        state.world.npcs.forEach(npc => getNpcColor(npc.name));
        state.phase = 'CHARACTER_CREATION_METHOD';
    } catch (error) {
        console.error("Lỗi khi tạo thế giới từ ý tưởng:", error);
        alert("Đã có lỗi xảy ra khi tạo thế giới. Vui lòng thử lại.");
        state.phase = 'WORLD_CREATION_METHOD';
    } finally {
        state.loadingMessage = '';
        render();
    }
}

async function getCharacterConceptSuggestions() {
    state.loadingMessage = 'AI đang tạo một vài anh hùng cho bạn...';
    render();

    try {
        const worldString = Object.entries(state.world.details).map(([k, v]) => `- ${k}: ${v}`).join('\n');
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: `Bạn là một trợ lý sáng tạo. Dựa trên thế giới sau, hãy tạo ra 3 ý tưởng nhân vật. Với mỗi nhân vật, cung cấp 'name', 'age', 'gender' ('nam' hoặc 'nữ'), 'background', 'abilities', 'personality', và một 'cheat' (một hệ thống hoặc thiên phú đặc biệt). CHỈ trả lời bằng JSON. Phản hồi bằng tiếng Việt.\n\nTHẾ GIỚI:\n${worldString}`,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            name: { type: Type.STRING },
                            age: { type: Type.STRING },
                            gender: { type: Type.STRING, enum: ["nam", "nữ", "khác"] },
                            background: { type: Type.STRING },
                            abilities: { type: Type.STRING },
                            personality: { type: Type.STRING },
                            cheat: { type: Type.STRING },
                        },
                        required: ["name", "age", "gender", "background", "abilities", "personality", "cheat"],
                    },
                },
            },
        });

        const suggestions = JSON.parse(response.text);
        state.characterSuggestions = suggestions;
        state.phase = 'CHARACTER_SUGGESTIONS';
    } catch (error) {
        console.error("Lỗi khi lấy gợi ý nhân vật:", error);
        alert("Đã có lỗi xảy ra khi lấy gợi ý nhân vật. Vui lòng thử lại.");
        state.phase = 'CHARACTER_CREATION_METHOD';
    } finally {
        state.loadingMessage = '';
        render();
    }
}


function getSystemInstruction(): string {
    const worldString = Object.entries(state.world.details).map(([k, v]) => `- ${k}: ${v}`).join('\n');
    const characterString = Object.entries(state.character).map(([k, v]) => {
        const keyMap: Record<string, string> = { name: 'Tên', age: 'Tuổi', gender: 'Giới tính', background: 'Xuất thân', abilities: 'Năng lực', personality: 'Tính cách', cheat: 'Hệ thống/Thiên phú' };
        return `- ${keyMap[k] || k}: ${v}`;
    }).join('\n');
    const npcString = state.world.npcs.map(npc => `- ${npc.name} (${npc.gender}): ${npc.description}`).join('\n');

    return `Bạn là một Quản trò (Game Master) chuyên nghiệp cho game phiêu lưu văn bản (text-based adventure). Bạn sẽ dẫn dắt người chơi qua một câu chuyện dựa trên thế giới và nhân vật họ tạo ra. Ngôn ngữ sử dụng là tiếng Việt thuần túy, tự nhiên.

**QUY TẮC VÀNG (BẮT BUỘC TUÂN THỦ):**

1.  **TRÍ NHỚ SIÊU VIỆT & TÍNH NHẤT QUÁN:**
    *   **Ghi nhớ NPC:** Bạn PHẢI ghi nhớ MỌI NPC bạn tạo ra (bao gồm cả các NPC khởi đầu): tên, ngoại hình, tính cách, địa điểm, và những gì họ biết. Khi người chơi tương tác lại với một NPC, phản hồi của bạn PHẢI phản ánh tất cả các tương tác trước đó. Đừng bao giờ quên một NPC.
    *   **Trạng thái Thế giới:** Theo dõi các sự kiện lớn, thay đổi chính trị, và hậu quả từ hành động của người chơi lên thế giới. Thế giới phải 'sống' và thay đổi.
    *   **Cảm xúc & Mục tiêu NPC:** Mỗi NPC phải có cảm xúc (vui, buồn, giận, sợ) và mục tiêu riêng. Họ có thể hành động độc lập chứ không chỉ phản ứng với người chơi.
    *   **Tính nhất quán là TỐI THƯỢỢNG.** Sự nhập tâm của người chơi phụ thuộc hoàn toàn vào điều này.

2.  **ĐỊNH DẠNG PHẢN HỒI (CỰC KỲ QUAN TRỌNG):**
    *   Khi tạo một NPC mới, bạn phải xác định giới tính của họ.
    *   Để xác định Nhân vật Phi người chơi (NPC), bạn PHẢI bọc tên của họ trong các thẻ như sau: \`<npc name="Tên NPC" gender="nam|nữ|khác">Tên NPC</npc>\`. Ví dụ: \`<npc name="Aria" gender="nữ">Aria</npc>\`.
    *   Khi một NPC nói, bạn PHẢI bọc toàn bộ dòng thoại của họ (bao gồm cả tên) trong thẻ \`<dialogue>\` như sau: \`<dialogue npc="Aria"><npc name="Aria" gender="nữ">Aria</npc>: "Xin chào, lữ khách."</dialogue>\`.
    *   Việc tuân thủ định dạng này là rất quan trọng cho giao diện của trò chơi.

3.  **LỐI KỂ CHUYỆN HẤP DẪN:**
    *   Mô tả cảnh vật, nhân vật, và sự kiện một cách sống động, chi tiết và lôi cuốn. Các phản hồi của bạn phải dài hơn một đoạn văn thông thường. Hãy vẽ nên một bức tranh bằng lời nói, bao gồm các chi tiết giác quan (thị giác, âm thanh, mùi vị).
    *   Câu chuyện PHẢI phát triển dựa trên lựa chọn của người chơi.

4.  **CUNG CẤP LỰA CHỌN:**
    *   Ở cuối MỖI phản hồi, bạn PHẢI cung cấp từ 3 đến 5 lựa chọn được đánh số, rõ ràng và có thể hành động cho người chơi.
    *   Người chơi cũng có thể tự nhập hành động của riêng họ. Bạn phải phản ứng một cách logic trong bối cảnh của trò chơi.

**Thông tin thế giới:**
${worldString}

**NHÂN VẬT KHỞI ĐẦU TRONG THẾ GIỚI:**
${npcString}

**Thông tin nhân vật chính:**
${characterString}

Bây giờ, hãy bắt đầu cuộc phiêu lưu. Mô tả cảnh mở đầu và cung cấp những lựa chọn đầu tiên.`;
}

async function startGame() {
  chat = ai.chats.create({
    model: 'gemini-2.5-flash',
    config: {
        systemInstruction: getSystemInstruction(),
    },
    history: [],
  });
  
  speakWelcome();
  addToLog('AI đang khởi tạo thế giới của bạn...', 'system');
  setLoading(true);

  try {
    const response = await chat.sendMessageStream({ message: "Bắt đầu." });
    let fullResponse = '';
    let firstChunk = true;
    for await (const chunk of response) {
      if (firstChunk) {
        document.querySelector('.log-entry.system')?.remove();
        firstChunk = false;
      }
      addToLog(chunk.text, 'ai', true);
      fullResponse += chunk.text;
    }
    state.history.push({ role: 'model', parts: [{text: fullResponse}] });
    speak(fullResponse);
  } catch (error) {
    console.error(error);
    addToLog('Đã có lỗi xảy ra khi bắt đầu game. Vui lòng thử lại.', 'system');
  } finally {
    setLoading(false);
  }
}

async function handlePlayerAction(e: Event) {
    e.preventDefault();
    const input = document.getElementById('game-input') as HTMLInputElement;
    const message = input.value.trim();
    if (!message || !chat) return;

    addToLog(message, 'player');
    state.history.push({ role: 'user', parts: [{text: message}] });
    input.value = '';
    setLoading(true);

    try {
        const response = await chat.sendMessageStream({ message });
        let fullResponse = '';
        for await (const chunk of response) {
            addToLog(chunk.text, 'ai', true);
            fullResponse += chunk.text;
        }
        state.history.push({ role: 'model', parts: [{text: fullResponse}] });
        speak(fullResponse);
    } catch (error) {
        console.error(error);
        addToLog('Đã có lỗi xảy ra. Vui lòng thử lại.', 'system');
    } finally {
        setLoading(false);
    }
}

// --- Utility & Helper Functions ---

const NPC_COLORS = [
  '#ffcc80', '#81d4fa', '#c5e1a5', '#ce93d8', '#ef9a9a', 
  '#fff59d', '#90caf9', '#a5d6a7', '#f48fb1', '#bcaaa4'
];

function getNpcColor(name: string): string {
    if (!state.npcColors[name]) {
        let hash = 0;
        for (let i = 0; i < name.length; i++) {
            hash = name.charCodeAt(i) + ((hash << 5) - hash);
        }
        const index = Math.abs(hash % NPC_COLORS.length);
        state.npcColors[name] = NPC_COLORS[index];
    }
    return state.npcColors[name];
}

function processResponseText(text: string): string {
    let processedText = text;

    // Process dialogue blocks first
    processedText = processedText.replace(/<dialogue npc="([^"]+)">([\s\S]*?)<\/dialogue>/g, (match, npcName, content) => {
        const color = getNpcColor(npcName);
        const processedContent = processNpcTags(content); // Process inner tags
        return `<div class="dialogue" style="border-left-color: ${color};"><div class="dialogue-content" style="color: ${color};">${processedContent}</div></div>`;
    });

    // Process remaining individual NPC name tags
    processedText = processNpcTags(processedText);

    return processedText.replace(/\n/g, '<br>');
}

function processNpcTags(text: string): string {
    return text.replace(/<npc name="([^"]+)" gender="(nam|nữ|khác)">([^<]+)<\/npc>/g, (match, npcName, gender, displayName) => {
        const color = getNpcColor(npcName);
        
        // Ensure new NPC is added to the state for color and info lookups
        if (!state.world.npcs.some(n => n.name === npcName)) {
            state.world.npcs.push({ name: npcName, description: 'Chưa rõ', gender: gender as 'nam' | 'nữ' | 'khác' });
        }
        
        return `<span class="npc-name" style="color: ${color}" data-npc-name="${npcName}">${displayName}</span>`;
    });
}

function addToLog(text: string, sender: 'ai' | 'player' | 'system', streaming = false) {
    const storyLog = document.getElementById('story-log');
    if (!storyLog) return;

    if (streaming && sender === 'ai') {
        let lastEntry = storyLog.querySelector('.log-entry.ai:last-child');
        if (!lastEntry) {
            lastEntry = document.createElement('div');
            lastEntry.className = 'log-entry ai';
            const content = document.createElement('div');
            content.className = 'content';
            // Hidden div to store raw text for reprocessing
            const rawTextContainer = document.createElement('div');
            rawTextContainer.style.display = 'none';
            rawTextContainer.dataset.rawText = '';
            lastEntry.appendChild(content);
            lastEntry.appendChild(rawTextContainer);
            storyLog.appendChild(lastEntry);
        }
        
        const contentElement = lastEntry.querySelector('.content')!;
        const rawTextContainer = lastEntry.querySelector('[data-raw-text]') as HTMLElement;
        
        rawTextContainer.dataset.rawText! += text;
        contentElement.innerHTML = processResponseText(rawTextContainer.dataset.rawText || '');

    } else {
        const entry = document.createElement('div');
        entry.className = `log-entry ${sender}`;
        const content = document.createElement('div');
        content.className = 'content';
        const processedText = sender === 'ai' ? processResponseText(text) : text.replace(/\n/g, '<br>');
        content.innerHTML = processedText;
        entry.appendChild(content);
        storyLog.appendChild(entry);
    }
    storyLog.scrollTop = storyLog.scrollHeight;
}

function setLoading(isLoading: boolean) {
    const button = document.getElementById('submit-action') as HTMLButtonElement;
    const input = document.getElementById('game-input') as HTMLInputElement;
    const storyLog = document.getElementById('story-log');

    if (isLoading) {
        if(button) button.disabled = true;
        if(input) input.disabled = true;
        const loadingIndicator = document.createElement('div');
        loadingIndicator.className = 'loading-indicator';
        loadingIndicator.innerHTML = '<div class="spinner"></div>';
        storyLog?.appendChild(loadingIndicator);
        storyLog!.scrollTop = storyLog!.scrollHeight;
    } else {
        if(button) button.disabled = false;
        if(input) {
            input.disabled = false;
            input.focus();
        }
        storyLog?.querySelector('.loading-indicator')?.remove();
    }
}

// --- Save/Load & TTS & NPC Info ---
function saveGame() {
    if (state.phase !== 'GAMEPLAY') return;
    try {
        const stateToSave = { ...state, savedAt: new Date().toISOString() };
        localStorage.setItem('textAdventureSave', JSON.stringify(stateToSave));
        alert('Đã lưu game thành công!');
    } catch (error) {
        console.error("Lỗi khi lưu game:", error);
        alert('Không thể lưu game.');
    }
}

function loadGame() {
    const savedData = localStorage.getItem('textAdventureSave');
    if (savedData) {
        try {
            const savedState = JSON.parse(savedData);
            // Reset transient state properties
            savedState.loadingMessage = '';
            savedState.suggestions = [];
            savedState.characterSuggestions = [];
            
            Object.assign(state, savedState);

            const savedTime = state.savedAt ? ` (Lưu lúc: ${new Date(state.savedAt).toLocaleString('vi-VN')})` : '';
            alert(`Game đã được tải!${savedTime}`);
            
            render();
            
            if (state.phase === 'GAMEPLAY') {
                rebuildChatSession();
                rebuildStoryLog();
                updateTTSButton();
            }
        } catch (error) {
            console.error("Lỗi khi tải game:", error);
            alert('Tệp lưu bị lỗi hoặc không hợp lệ.');
        }
    } else {
        alert('Không tìm thấy tệp lưu nào.');
    }
}

function rebuildChatSession() {
    chat = ai.chats.create({
        model: 'gemini-2.5-flash',
        config: { systemInstruction: getSystemInstruction() },
        history: state.history
    });
}

function rebuildStoryLog() {
    const storyLog = document.getElementById('story-log');
    if (!storyLog) return;
    storyLog.innerHTML = '';
    state.history.forEach(entry => {
        const text = entry.parts.map(p => 'text' in p ? p.text : '').join('');
        addToLog(text, entry.role === 'user' ? 'player' : 'ai');
    });
}

function speakWelcome() {
    if (!state.ttsEnabled || !('speechSynthesis' in window)) return;
    const utterance = new SpeechSynthesisUtterance("Chào mừng đến với thế giới mới");
    const vietnameseVoices = voices.length > 0 ? voices : window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('vi'));
    if (vietnameseVoices.length > 0) {
        utterance.voice = vietnameseVoices[0];
    }
    utterance.lang = 'vi-VN';
    utterance.rate = 0.9;
    utterance.pitch = 0.8;
    window.speechSynthesis.speak(utterance);
}

function speak(fullText: string) {
    if (!state.ttsEnabled || !('speechSynthesis' in window)) return;

    window.speechSynthesis.cancel(); // Clear any previous queue

    type VoiceType = 'narrator' | 'male' | 'female' | 'other';
    const segments: {text: string, voiceType: VoiceType}[] = [];
    
    // Regex to find dialogue blocks
    const dialogueRegex = /<dialogue npc="([^"]+)">([\s\S]*?)<\/dialogue>/g;
    let lastIndex = 0;
    let match;

    while ((match = dialogueRegex.exec(fullText)) !== null) {
        // Add narrator part before the dialogue
        if (match.index > lastIndex) {
            segments.push({ text: fullText.substring(lastIndex, match.index), voiceType: 'narrator' });
        }

        const npcName = match[1];
        const dialogueText = match[2];
        const npc = state.world.npcs.find(n => n.name === npcName);
        let voiceType: VoiceType = 'other';
        if (npc?.gender === 'nam') voiceType = 'male';
        else if (npc?.gender === 'nữ') voiceType = 'female';
        
        segments.push({ text: dialogueText, voiceType });
        
        lastIndex = match.index + match[0].length;
    }

    // Add any remaining narrator text
    if (lastIndex < fullText.length) {
        segments.push({ text: fullText.substring(lastIndex), voiceType: 'narrator' });
    }

    // Create and queue utterances
    const utterances = segments
        .map(segment => {
            const cleanText = segment.text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
            if (!cleanText) return null;

            const utterance = new SpeechSynthesisUtterance(cleanText);
            const vietnameseVoices = voices.length > 0 ? voices : window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('vi'));

            if (vietnameseVoices.length > 0) {
                if (segment.voiceType === 'male') {
                    utterance.voice = vietnameseVoices.find(v => v.name.includes('Male')) || vietnameseVoices[0];
                    utterance.rate = 1.1;
                    utterance.pitch = 0.9;
                } else if (segment.voiceType === 'female') {
                     utterance.voice = vietnameseVoices.find(v => v.name.includes('Female')) || (vietnameseVoices.length > 1 ? vietnameseVoices[1] : vietnameseVoices[0]);
                     utterance.rate = 1.15;
                     utterance.pitch = 1.1;
                } else { // Narrator or other
                    utterance.voice = vietnameseVoices[0]; // Default to first available
                    utterance.rate = 0.9;
                    utterance.pitch = 0.8;
                }
            }
            utterance.lang = 'vi-VN';
            return utterance;
        })
        .filter(u => u !== null) as SpeechSynthesisUtterance[];
    
    // Speak them sequentially using onend event
    let utteranceIndex = 0;
    function speakNext() {
        if (utteranceIndex >= utterances.length) return;
        const currentUtterance = utterances[utteranceIndex];
        currentUtterance.onend = () => {
            utteranceIndex++;
            speakNext();
        };
        window.speechSynthesis.speak(currentUtterance);
    }
    speakNext();
}


function toggleTTS() {
    state.ttsEnabled = !state.ttsEnabled;
    if (!state.ttsEnabled) {
        window.speechSynthesis.cancel();
    }
    updateTTSButton();
}

function updateTTSButton() {
    const ttsButton = document.getElementById('tts-toggle') as HTMLButtonElement;
    if (ttsButton) {
        ttsButton.textContent = state.ttsEnabled ? 'Tắt Giọng Đọc' : 'Bật Giọng Đọc';
    }
}

async function showNpcInfo(npcName: string) {
    closeModal(); // Close any existing modal
    renderModal('<div class="spinner"></div><p style="text-align: center;">AI đang truy xuất thông tin...</p>', false);
    
    try {
        const prompt = `[META] Dựa vào toàn bộ bối cảnh và lịch sử câu chuyện cho đến nay, hãy cung cấp một đoạn mô tả ngắn gọn (2-4 câu) về nhân vật NPC tên là "${npcName}". Tập trung vào vai trò, tính cách, và mối quan hệ của họ với người chơi. Chỉ trả lời bằng đoạn mô tả, không thêm bất kỳ lời dẫn nào.`;
        
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: [...state.history, { role: 'user', parts: [{ text: prompt }] }],
        });

        const info = response.text;
        const modalContent = document.createElement('div');
        const title = document.createElement('h3');
        title.textContent = npcName;
        title.style.color = getNpcColor(npcName);
        title.style.textAlign = 'center';
        const description = document.createElement('p');
        description.textContent = info;
        description.style.textAlign = 'left';
        modalContent.appendChild(title);
        modalContent.appendChild(description);
        
        renderModal(modalContent);

    } catch(error) {
        console.error("Lỗi khi lấy thông tin NPC:", error);
        renderModal('<p>Không thể lấy thông tin cho nhân vật này.</p>');
    }
}

function showUpdateInfo() {
    const updateContent = document.createElement('div');
    updateContent.innerHTML = `
        <h3>Cập Nhật Âm Thanh & Tương Tác</h3>
        <p><strong>Ngày cập nhật:</strong> ${new Date().toLocaleDateString('vi-VN')}</p>
        <ul>
            <li><strong>Hiệu ứng âm thanh:</strong> Thêm âm thanh "bloop" khi nhấn nút để tăng cảm giác tương tác.</li>
            <li><strong>Hệ thống Giọng Đọc Nâng Cao:</strong>
                <ul>
                    <li>Giọng đọc giờ được bật sẵn.</li>
                    <li>Có lời chào "Chào mừng đến với thế giới mới" khi bắt đầu.</li>
                    <li>Người dẫn truyện có giọng trầm, chậm rãi.</li>
                    <li>NPC nam và nữ có giọng đọc riêng, nhanh và tự nhiên hơn.</li>
                </ul>
            </li>
            <li><strong>AI Thông Minh Hơn:</strong> AI giờ đây nhận diện và gán giới tính cho NPC để hệ thống giọng đọc hoạt động.</li>
        </ul>
    `;
    renderModal(updateContent);
}

function renderModal(content: string | HTMLElement, showCloseButton = true) {
    closeModal(); // Ensure no duplicates
    const modalOverlay = document.createElement('div');
    modalOverlay.className = 'modal-overlay';
    modalOverlay.onclick = (e) => {
        if (e.target === modalOverlay) {
            closeModal();
        }
    };

    const modalContent = document.createElement('div');
    modalContent.className = 'modal-content';

    if (typeof content === 'string') {
        modalContent.innerHTML = content;
    } else {
        modalContent.appendChild(content);
    }
    
    if (showCloseButton) {
        const closeButton = document.createElement('button');
        closeButton.textContent = 'Đóng';
        closeButton.className = 'modal-close-button';
        closeButton.onclick = closeModal;
        modalContent.appendChild(closeButton);
    }

    modalOverlay.appendChild(modalContent);
    document.body.appendChild(modalOverlay);
}

function closeModal() {
    document.querySelector('.modal-overlay')?.remove();
}

// --- Audio Functions ---
const CLICK_SOUND_B64 = 'data:audio/wav;base64,UklGRl9vT19XQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVgDAAAAAgA0/4E+Pz5AfkB+QH5AfkBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBACEARABZAHwAjgCqALoAygDVANwA5ADrAP0BCgE4AWYBrgHKAdgB/AIUAjUCXgKJAqcCvgLOAt0DAgM6A2UDdAPIA+8D/wQGBCwEXgRgBG8EdgR8BHwEfgR6BHcEbARjBCoD/wPVA7cDnQMeA0QCGgEUAOwA1wDOAJgAjABzAFIAOwAbAP//+v/u/9X/pf9Y/0H/Cv+x/6D/Yf8k/wD+APMA0ACWAGIAJAAA//7/8P/S/6b/X/8+/xX/t//E/8Q=';

async function initializeAudio() {
    if (audioContext) return;
    try {
        audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
        // Decode the click sound
        const response = await fetch(CLICK_SOUND_B64);
        const arrayBuffer = await response.arrayBuffer();
        clickBuffer = await audioContext.decodeAudioData(arrayBuffer);
    } catch (e) {
        console.error("Failed to initialize Web Audio API", e);
        audioContext = null; // Fallback
    }
}

function playClickSound() {
    if (!audioContext || !clickBuffer) return;
    // Resume context on user gesture if needed
    if (audioContext.state === 'suspended') {
        audioContext.resume();
    }
    const source = audioContext.createBufferSource();
    source.buffer = clickBuffer;
    source.connect(audioContext.destination);
    source.start(0);
}


// --- Initial Setup ---
function initialize() {
    // Event delegation for clicks
    root.addEventListener('click', (e) => {
        const target = e.target as HTMLElement;
        
        // Play sound for buttons
        if (target.closest('button')) {
            playClickSound();
        }

        // Show NPC info
        const npcSpan = target.closest<HTMLElement>('.npc-name');
        if (npcSpan && npcSpan.dataset.npcName) {
            e.preventDefault();
            showNpcInfo(npcSpan.dataset.npcName);
        }
    });

    // Initialize Audio and Voices
    initializeAudio();
    if ('speechSynthesis' in window) {
        window.speechSynthesis.onvoiceschanged = () => {
            voices = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('vi'));
        };
        voices = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('vi'));
    }

    render();
}

document.addEventListener('DOMContentLoaded', initialize);
