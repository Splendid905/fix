// Marking runs in the browser: fine for practice, not for official graded results.
(function (global) {
  'use strict';

  function shuffle(items) {
    var copy = items.slice();
    for (var index = copy.length - 1; index > 0; index--) {
      var swapIndex = Math.floor(Math.random() * (index + 1));
      var current = copy[index];
      copy[index] = copy[swapIndex];
      copy[swapIndex] = current;
    }
    return copy;
  }

  function historyKey(chapterId) {
    return 'fixerctrl.quiz.' + chapterId;
  }

  function loadHistory(chapterId) {
    try {
      return JSON.parse(localStorage.getItem(historyKey(chapterId))) || { attempts: [] };
    } catch (error) {
      return { attempts: [] };
    }
  }

  function buildAttempt(bank, chapterId, count) {
    var previous = loadHistory(chapterId).attempts.slice(-1)[0];
    var previousIds = previous ? previous.ids : [];
    var fresh = bank.filter(function (question) { return previousIds.indexOf(question.id) === -1; });
    var pool = fresh.length >= count ? fresh : bank;
    var selected = shuffle(pool).slice(0, count);

    return shuffle(selected).map(function (question) {
      return Object.assign({}, question, { options: shuffle(question.options) });
    });
  }

  function markAttempt(attempt, responses, passPercent) {
    var review = attempt.map(function (question) {
      var given = (responses[question.id] || []).slice().sort();
      var correct = question.answer.slice().sort();
      var ok = given.length === correct.length && given.every(function (answer, index) {
        return answer === correct[index];
      });
      return { id: question.id, topic: question.topic, prompt: question.prompt, ok: ok, given: given, correct: correct, explanation: question.explanation };
    });
    var score = review.filter(function (item) { return item.ok; }).length;
    var percent = attempt.length ? Math.round(score / attempt.length * 100) : 0;
    var weakTopics = [];
    review.forEach(function (item) {
      if (!item.ok && weakTopics.indexOf(item.topic) === -1) weakTopics.push(item.topic);
    });
    return { score: score, total: attempt.length, percent: percent, passed: percent >= passPercent, weakTopics: weakTopics, review: review };
  }

  function saveAttempt(chapterId, attempt, result) {
    try {
      var history = loadHistory(chapterId);
      history.attempts.push({ date: new Date().toISOString(), percent: result.percent, ids: attempt.map(function (question) { return question.id; }) });
      localStorage.setItem(historyKey(chapterId), JSON.stringify(history));
    } catch (error) {
      // Storage can be blocked; the practice attempt remains usable in memory.
    }
  }

  global.FixerCtrlQuiz = {
    shuffle: shuffle,
    loadHistory: loadHistory,
    buildAttempt: buildAttempt,
    markAttempt: markAttempt,
    saveAttempt: saveAttempt
  };
})(window);
