function initAvatarChat(section, toggle, { onReply, onVoice }) {
  const log = section.querySelector('.avatar-chat-log');
  const form = section.querySelector('.avatar-chat-form');
  const input = section.querySelector('#avatar-question');
  const mic = section.querySelector('.avatar-mic');
  const read = section.querySelector('.avatar-read');
  const notice = section.querySelector('.avatar-chat-notice');
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canRead = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  let recognition;
  let utterance;

  function stopVoice() {
    if (!utterance) return;
    utterance = undefined;
    window.speechSynthesis.cancel();
    onVoice(false);
  }

  function resetMicrophone() {
    mic.setAttribute('aria-pressed', 'false');
    mic.textContent = 'Use mic';
  }

  function close() {
    section.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    read.setAttribute('aria-pressed', 'false');
    stopVoice();
    if (recognition) {
      const listening = recognition;
      recognition = undefined;
      listening.abort();
    }
    resetMicrophone();
    notice.textContent = '';
  }

  toggle.addEventListener('click', () => {
    if (!section.hidden) {
      close();
      return;
    }
    section.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    input.focus();
  });

  section.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    close();
    toggle.focus();
  });

  function addMessage(text, visitor = false) {
    const message = document.createElement('p');
    message.className = visitor ? 'avatar-message is-visitor' : 'avatar-message';
    message.textContent = text;
    log.append(message);
  }

  function readReply(text) {
    if (read.getAttribute('aria-pressed') !== 'true') return;
    stopVoice();
    const answer = new SpeechSynthesisUtterance(text);
    answer.lang = 'en';
    utterance = answer;
    answer.onstart = () => {
      if (utterance === answer) onVoice(true);
    };
    answer.onend = answer.onerror = () => {
      if (utterance !== answer) return;
      utterance = undefined;
      onVoice(false);
    };
    window.speechSynthesis.speak(answer);
  }

  function sendQuestion(question) {
    const text = question.trim();
    if (!text) return;
    const reply = avatarReply(text);
    input.value = '';
    notice.textContent = '';
    addMessage(text, true);
    addMessage(reply.text);
    log.scrollTop = log.scrollHeight;
    onReply(reply.wave);
    readReply(reply.text);
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    sendQuestion(input.value);
  });

  section.querySelectorAll('[data-prompt]').forEach((button) => {
    button.addEventListener('click', () => sendQuestion(button.dataset.prompt));
  });

  if (canRead) {
    read.hidden = false;
    read.addEventListener('click', () => {
      const enabled = read.getAttribute('aria-pressed') === 'true';
      read.setAttribute('aria-pressed', String(!enabled));
      if (enabled) stopVoice();
    });
  }

  if (SpeechRecognition && window.isSecureContext) {
    mic.hidden = false;
    section.querySelector('#avatar-mic-note').hidden = false;
    mic.addEventListener('click', () => {
      if (recognition) {
        recognition.stop();
        return;
      }
      const listening = new SpeechRecognition();
      listening.lang = 'en';
      listening.interimResults = false;
      recognition = listening;
      listening.onresult = (event) => {
        if (recognition !== listening) return;
        input.value = event.results[0][0].transcript.slice(0, input.maxLength);
        notice.textContent = 'Check the transcription, then press Send.';
        input.focus();
      };
      listening.onend = () => {
        if (recognition !== listening) return;
        recognition = undefined;
        resetMicrophone();
        if (notice.textContent === 'Listening…') notice.textContent = '';
      };
      listening.onerror = () => {
        if (recognition !== listening) return;
        recognition = undefined;
        resetMicrophone();
        notice.textContent = 'Voice input didn’t work. You can type your question instead.';
      };

      try {
        listening.start();
        mic.setAttribute('aria-pressed', 'true');
        mic.textContent = 'Stop listening';
        notice.textContent = 'Listening…';
      } catch {
        recognition = undefined;
        resetMicrophone();
        notice.textContent = 'The microphone is unavailable. You can still type a question.';
      }
    });
  }

  return { close };
}

function avatarReply(question) {
  const answers = [
    [/\b(cost|price|prices|quote|rates?|pricing|budget)\b/i,
      'A quote depends on the footage, the length of the finished edit, and the deadline. Send Rishabh those details through the project brief.'],
    [/\b(deadlines?|turnaround|available|availability|urgent|when)\b/i,
      'Have a date in mind? Add it to the project brief so Rishabh can confirm what’s possible.'],
    [/\b(hire|book|booking|contact|email|instagram|gmail|reach)\b/i,
      'You can email Rishabh at rishix290306@gmail.com, DM @rishi2903_ on Instagram, or start with the project brief in Contact.'],
    [/\b(brief|send|files?|assets|footage|references?)\b/i,
      'A short brief is enough to start. Include what the video should do, who it’s for, when you need it, and any footage or reference links you have.'],
    [/\b(edit|edits|editing|services?|vlogs?|short-form|showreel|diwali|color|sound|pacing)\b/i,
      'Rishabh edits vlogs and short-form videos, with a focus on pacing, sound, and color. You can see examples in Selected Edits.'],
    [/\b(thanks|thank you)\b/i,
      'Anytime. If an edit comes to mind, I can point you toward the project brief.']
  ];
  if (/^(hi|hey|hello|wave|say hi|give me a wave)[!.? ]*$/i.test(question)) {
    return { text: 'Hey! I can tell you what Rishabh edits or help you figure out what to send him.', wave: true };
  }

  const match = answers.find(([pattern]) => pattern.test(question));
  return { text: match?.[1] ?? 'I can answer quick questions about editing services, rates, and project briefs. For anything specific, send Rishabh a note through Contact.' };
}
