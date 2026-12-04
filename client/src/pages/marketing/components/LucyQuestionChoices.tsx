import { useId, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { LucyChoiceQuestion } from '../lib/lucyStudioApi';

export function LucyQuestionChoices({ interaction, questionId, disabled, onAnswer }: {
  interaction: LucyChoiceQuestion;
  questionId: string;
  disabled: boolean;
  onAnswer: (selected: number[]) => void;
}) {
  const name = useId();
  const [selected, setSelected] = useState<number[]>([]);
  const multiple = interaction.type === 'multiple';
  const turkish = interaction.language === 'tr';
  const label = turkish ? (multiple ? 'Bir veya daha fazla seçenek işaretle' : 'Bir seçenek işaretle')
    : (multiple ? 'Select one or more' : 'Select one');

  return (
    <form className="lucy-studio__question" lang={interaction.language} onSubmit={(event) => {
      event.preventDefault();
      if (!disabled && selected.length) onAnswer([...selected].sort((a, b) => a - b));
    }}>
      <fieldset disabled={disabled} aria-describedby={questionId}>
        <legend>{label}</legend>
        <div className="lucy-studio__choices">
          {interaction.options.map((option, index) => (
            <label key={index}>
              <input name={name} type={multiple ? 'checkbox' : 'radio'} checked={selected.includes(index)}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setSelected((current) => !multiple ? [index] : checked
                    ? [...current, index] : current.filter((selectedIndex) => selectedIndex !== index));
                }} />
              <span>{option}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <button className="lucy-studio__primary" type="submit" disabled={disabled || !selected.length}>
        {turkish ? 'Seçimi gönder' : 'Send selection'} <ArrowRight size={15} aria-hidden="true" />
      </button>
    </form>
  );
}
