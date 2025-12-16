import { initializeDatabase, getWordsByGrade } from '../database/hanjaDB';
import wordDataJson from '../data/wordData.json';
import { HanjaGrade, HanjaWordCard } from '../types';
import { shuffleArray } from '../utils/shuffle';
import { getBookmarkedWordIds } from '../database/hanjaDB';

type QuestionType = 'meaning' | 'word';

export interface QuizQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  options: string[];
  correctAnswer: string;
  word: HanjaWordCard;
}

/**
 * 간단한 객관식 퀴즈 생성을 담당하는 서비스
 */
export class QuizService {
  /**
   * 선택된 급수를 기반으로 문제 풀을 가져옴 (SQLite 우선, 실패 시 JSON 폴백)
   */
  static async getWordPool(grades: HanjaGrade[]): Promise<HanjaWordCard[]> {
    const fallback = (wordDataJson as HanjaWordCard[]).filter(word =>
      grades.includes(word.grade)
    );

    try {
      await initializeDatabase();
      const words: HanjaWordCard[] = [];
      const bookmarked = new Set(await getBookmarkedWordIds());

      for (const grade of grades) {
        const gradeWords = await getWordsByGrade(grade);
        const filtered = gradeWords.filter(
          w => !bookmarked.has(w.id)
        );
        words.push(...filtered);
      }

      if (words.length === 0) {
        return fallback;
      }

      return words;
    } catch (error) {
      console.warn('⚠️ SQLite 퀴즈 데이터 로드 실패, JSON 폴백 사용:', error);
      return fallback;
    }
  }

  /**
   * 객관식 퀴즈 생성 (한자→뜻 또는 뜻→한자)
   */
  static generateQuestions(
    pool: HanjaWordCard[],
    count: number
  ): QuizQuestion[] {
    const shuffledPool = shuffleArray(pool);
    const questions: QuizQuestion[] = [];

    for (const word of shuffledPool) {
      if (questions.length >= count) {
        break;
      }

      const type: QuestionType = Math.random() > 0.5 ? 'meaning' : 'word';
      const question = this.buildQuestion(word, pool, type);

      if (question) {
        questions.push(question);
      }
    }

    return questions;
  }

  private static buildQuestion(
    word: HanjaWordCard,
    pool: HanjaWordCard[],
    type: QuestionType
  ): QuizQuestion | null {
    const correctAnswer = type === 'meaning' ? word.meaning : word.word;
    const distractorField = type === 'meaning' ? 'meaning' : 'word';

    const otherOptions = this.pickOptions(
      pool,
      word.id,
      distractorField,
      correctAnswer,
      2
    );

    if (otherOptions.length < 2) {
      return null;
    }

    const options = shuffleArray([correctAnswer, ...otherOptions]);

    return {
      id: `${word.id}-${type}`,
      type,
      prompt: type === 'meaning' ? word.word : word.meaning,
      options,
      correctAnswer,
      word,
    };
  }

  /**
   * 오답지 생성 (중복/공백/동일값 제외)
   */
  private static pickOptions(
    pool: HanjaWordCard[],
    excludeId: string,
    field: 'word' | 'meaning',
    correct: string,
    count: number
  ): string[] {
    const candidates = shuffleArray(pool).filter(
      item =>
        item.id !== excludeId &&
        item[field] &&
        item[field] !== correct &&
        item[field].trim().length > 0
    );

    const unique = new Set<string>();
    const options: string[] = [];

    for (const item of candidates) {
      if (options.length >= count) break;
      if (!unique.has(item[field])) {
        unique.add(item[field]);
        options.push(item[field]);
      }
    }

    return options;
  }
}
