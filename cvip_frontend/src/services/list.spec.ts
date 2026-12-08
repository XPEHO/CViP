import { describe, expect, it } from 'vitest'
import { moveItem, splitList, toggleItem } from './list'

describe('moveItem', () => {
  it('déplace un élément vers le haut ou le bas', () => {
    expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b'])
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c'])
  })

  it('ne change rien aux extrémités', () => {
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b'])
    expect(moveItem(['a', 'b'], 1, 1)).toEqual(['a', 'b'])
  })
})

describe('toggleItem', () => {
  it('ajoute un élément absent en fin de liste et retire un élément présent', () => {
    expect(toggleItem(['a', 'b'], 'c')).toEqual(['a', 'b', 'c'])
    expect(toggleItem(['a', 'b', 'c'], 'b')).toEqual(['a', 'c'])
  })
})

describe('splitList', () => {
  it('découpe une saisie séparée par des virgules', () => {
    expect(splitList(' Vue.js, , Node.js ')).toEqual(['Vue.js', 'Node.js'])
  })
})
