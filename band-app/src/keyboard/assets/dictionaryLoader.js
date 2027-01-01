import file from '@system.file'
import base from './cn.js'
import { createInputMethod } from './dicUtil.js'

// Keep single-character input available even when package resource reads fail.
export function createDictionaryLoader() {
  let engine = null
  let pending = null
  let reading = false
  let disposed = false
  const missing = new Set()

  function pump() {
    if (disposed || reading || !pending) return
    if (!engine) {
      engine = createInputMethod()
      engine.initDict(JSON.parse(base))
    }
    const request = pending
    const letters = engine.requiredShards(request.word)
    for (const key in engine.dict.shards) {
      if (letters.indexOf(key) < 0) delete engine.dict.shards[key]
    }
    for (const letter of letters) {
      if (engine.dict.shards[letter] || missing.has(letter)) continue
      reading = true
      const finish = data => {
        if (disposed) return
        reading = false
        if (data) {
          try {
            engine.installShard(letter, JSON.parse(data.text))
          } catch (e) { missing.add(letter) }
        } else missing.add(letter)
        pump()
      }
      try {
        file.readText({
          uri: '/keyboard/assets/dictionary/words-' + letter + '.txt',
          success: finish,
          fail: () => finish(null)
        })
      } catch (e) { finish(null) }
      return
    }
    pending = null
    request.callback(engine.getHanzi(request.word), engine.getSegmentedDisplay(request.word))
  }

  return {
    search(word, callback) {
      pending = { word, callback }
      pump()
    },
    cancel() { pending = null },
    destroy() {
      disposed = true
      pending = null
      engine = null
    }
  }
}
