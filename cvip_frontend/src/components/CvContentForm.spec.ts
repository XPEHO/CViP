import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { reactive } from 'vue'
import type { CvContent } from '@/api/cv/cv.api'
import CvContentForm from './CvContentForm.vue'
import RichTextField from './RichTextField.vue'

/** Fictitious CV with two skills and two experiences, to exercise the reordering. */
function cv(): CvContent {
  return {
    first_name: 'Camille',
    last_name: 'Exemple',
    job_title: 'Développeuse',
    years_of_experience: 5,
    summary: 'Profil fictif.',
    ai_expertise: '',
    skills: [
      { name: 'Vue', level: 4, years: 3 },
      { name: 'Node', level: null, years: null },
    ],
    languages: [{ code: 'en', level: 'B2' }],
    education: [{ degree: 'Master', school: 'École fictive', year: 2020 }],
    certifications: [],
    experiences: [
      {
        kind: 'mission',
        company: 'Client A',
        title: 'Dev',
        start_date: '2020-01-01',
        end_date: null,
        description: 'Tâches.',
        skills: ['Vue'],
      },
      {
        kind: 'mission',
        company: 'Client B',
        title: 'Lead',
        start_date: '2018-01-01',
        end_date: '2019-12-31',
        description: '',
        skills: [],
      },
    ],
    sectors: ['Banque'],
    interests: 'Lecture',
  }
}

/** Mounts the form on a CV and keeps the edited value in `model`. */
function mountForm() {
  const model = reactive(cv())
  const wrapper = mount(CvContentForm, { props: { modelValue: model } })
  return { wrapper, model }
}

describe('CvContentForm', () => {
  it('affiche l’identité du consultant et les champs du CV', () => {
    const { wrapper } = mountForm()

    expect(wrapper.get('.identity').text()).toBe('Camille Exemple')
    expect((wrapper.get('#job-title').element as HTMLInputElement).value).toBe('Développeuse')
    expect((wrapper.get('#years').element as HTMLInputElement).value).toBe('5')
    expect((wrapper.get('#env-0').element as HTMLInputElement).value).toBe('Vue')
  })

  it('modifie le titre et les années d’expérience, vide = null', async () => {
    const { wrapper, model } = mountForm()

    await wrapper.get('#job-title').setValue('Architecte')
    await wrapper.get('#years').setValue('')

    expect(model.job_title).toBe('Architecte')
    expect(model.years_of_experience).toBeNull()
  })

  it('modifie la date de fin d’une expérience (vide si en cours) et son environnement technique', async () => {
    const { wrapper, model } = mountForm()

    await wrapper.get('#end-0').setValue('2021-06-30')
    await wrapper.get('#end-1').setValue('')
    await wrapper.get('#env-0').setValue('Vue, Pinia, ')
    await wrapper.get('#env-0').trigger('change')
    await wrapper.get('#sectors').setValue('Banque, Assurance')
    await wrapper.get('#sectors').trigger('change')

    expect(model.experiences[0]!.end_date).toBe('2021-06-30')
    expect(model.experiences[1]!.end_date).toBeNull()
    expect(model.experiences[0]!.skills).toEqual(['Vue', 'Pinia'])
    expect(model.sectors).toEqual(['Banque', 'Assurance'])
  })

  it('laisse diplômes et certifications à leur écran, et affiche leur résumé fourni par la page', () => {
    const wrapper = mount(CvContentForm, {
      props: { modelValue: reactive(cv()) },
      slots: { training: '<section id="resume-formations">Résumé</section>' },
    })

    expect(wrapper.find('#degree-0').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Ajouter une certification')
    expect(wrapper.get('.cv-form__main > #resume-formations').text()).toBe('Résumé')
  })

  it('laisse les compétences à leur écran, et affiche leur résumé fourni par la page', () => {
    const wrapper = mount(CvContentForm, {
      props: { modelValue: reactive(cv()) },
      slots: { skills: '<section id="resume-competences">Résumé</section>' },
    })

    expect(wrapper.find('#skill-0').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Ajouter une compétence')
    expect(wrapper.get('.cv-form__side > #resume-competences').text()).toBe('Résumé')
  })

  it('saisit l’expertise IA et le type d’une expérience ; une nouvelle expérience est une mission', async () => {
    const { wrapper, model } = mountForm()

    const field = wrapper
      .findAllComponents(RichTextField)
      .find((candidate) => candidate.props('id') === 'ai-expertise')!
    field.vm.$emit('update:modelValue', 'Revue de code assistée.')
    await wrapper.get('#kind-1').setValue('previous')
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Ajouter une expérience')!
      .trigger('click')

    expect(model.ai_expertise).toBe('Revue de code assistée.')
    expect(model.experiences.map((e) => e.kind)).toEqual(['mission', 'previous', 'mission'])
    expect(wrapper.get('label[for="kind-1"]').text()).toBe('Type')
  })

  it('réordonne les expériences', async () => {
    const { wrapper, model } = mountForm()

    await wrapper.get('button[aria-label="Monter l’expérience Lead"]').trigger('click')

    expect(model.experiences.map((e) => e.title)).toEqual(['Lead', 'Dev'])
  })

  it('ajoute puis retire une expérience et une langue', async () => {
    const { wrapper, model } = mountForm()
    const click = async (label: string) =>
      wrapper
        .findAll('button')
        .find((button) => button.text() === label)!
        .trigger('click')

    await click('Ajouter une expérience')
    await click('Ajouter une langue')

    expect(model.experiences).toHaveLength(3)
    expect(model.languages).toEqual([
      { code: 'en', level: 'B2' },
      { code: '', level: 'B2' },
    ])

    const remove = wrapper.findAll('button').filter((button) => button.text() === 'Retirer')
    for (const button of remove.reverse()) await button.trigger('click')

    expect(model.experiences).toHaveLength(0)
    expect(model.languages).toHaveLength(0)
  })

  it('nomme les boutons de réordonnancement par numéro quand l’entrée n’a pas encore de nom', async () => {
    const { wrapper } = mountForm()
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Ajouter une expérience')!
      .trigger('click')

    expect(wrapper.find('button[aria-label="Monter l’expérience 3"]').exists()).toBe(true)
  })
})
