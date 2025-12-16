import {
  AdBannerSafe,
  HamburgerMenu,
  getAdUnitId,
  loadInterstitialAd,
  showInterstitialAd,
  GradeSelector,
} from '@/src/components';
import { QuizService, QuizQuestion } from '@/src/services';
import { useAppStore } from '@/src/stores/useAppStore';
import { getBookmarkedWordIds, toggleWordBookmark } from '@/src/database/hanjaDB';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  ImageBackground,
  Image,
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
const QUIZ_SIZE = 10;
const SWIPE_THRESHOLD = screenWidth * 0.2;

export default function QuizScreen() {
  const { selectedGrade, selectedGrades, isAdsRemoved } = useAppStore();
  const { setSelectedGrades } = useAppStore();
  const gradesToUse = useMemo(
    () => (selectedGrades.length > 0 ? selectedGrades : [selectedGrade]),
    [selectedGrade, selectedGrades]
  );

  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [correctWordIds, setCorrectWordIds] = useState<Set<string>>(new Set());
  const [bookmarkStatus, setBookmarkStatus] = useState<string | null>(null);
  const [dragonMood, setDragonMood] = useState<'idle' | 'correct' | 'wrong'>(
    'idle'
  );
  const [dragonSource, setDragonSource] = useState(
    require('@/assets/images/Dragon3.png')
  );
  const [isGradeSelectorVisible, setGradeSelectorVisible] = useState(false);

  const gradeLabel =
    gradesToUse && gradesToUse.length > 0 ? gradesToUse[0] : selectedGrade || '8급';

  useEffect(() => {
    loadInterstitialAd();
  }, []);

  // 애니메이션 값 (홈 카드와 유사한 틴더 스타일)
  const position = useRef(new Animated.ValueXY()).current;
  const backScale = useRef(new Animated.Value(0.95)).current;
  const backOpacity = useRef(new Animated.Value(0.7)).current;

  const currentQuestion = questions[currentIndex];
  const nextQuestion = questions[currentIndex + 1];
  const isHanjaPrompt =
    currentQuestion?.prompt &&
    /[\u4E00-\u9FFF]/.test(currentQuestion.prompt);

  const loadQuestions = async () => {
    setLoading(true);
    setError(null);
    setFinished(false);
    setSelectedOption(null);
    setScore(0);
    setCurrentIndex(0);
    setCorrectWordIds(new Set());
    setBookmarkStatus(null);
    setDragonMood('idle');
    setDragonSource(require('@/assets/images/Dragon3.png'));

    try {
      const pool = await QuizService.getWordPool(gradesToUse);
      if (pool.length < 3) {
        setError('문제를 만들 데이터가 부족합니다. 다른 급수를 선택해주세요.');
        return;
      }

      const generated = QuizService.generateQuestions(pool, QUIZ_SIZE);
      if (generated.length === 0) {
        setError('생성된 문제가 없습니다. 잠시 후 다시 시도해주세요.');
        return;
      }

      setQuestions(generated);
    } catch (err) {
      setError('퀴즈를 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQuestions();
  }, [gradesToUse.join(',')]);

  const resetStack = () => {
    position.setValue({ x: 0, y: 0 });
    backScale.setValue(0.95);
    backOpacity.setValue(0.7);
    setDragonMood('idle');
    setDragonSource(require('@/assets/images/Dragon3.png'));
  };

  const handleNext = (direction?: number) => {
    const nextIndex = currentIndex + 1;
    if (nextIndex >= questions.length) {
      setFinished(true);
      return;
    }

    setCurrentIndex(nextIndex);
    setSelectedOption(null);
  };

  const handleSelect = (option: string) => {
    if (!currentQuestion || selectedOption) return;
    setSelectedOption(option);
    const isCorrect = option === currentQuestion.correctAnswer;
    if (isCorrect) {
      setScore(prev => prev + 1);
      setCorrectWordIds(prev => {
        const next = new Set(prev);
        next.add(currentQuestion.word.id || currentQuestion.word);
        return next;
      });
      setDragonMood('correct');
      setDragonSource(
        Math.random() > 0.5
          ? require('@/assets/images/Dragon6.png')
          : require('@/assets/images/Dragon7.png')
      );
    } else {
      setDragonMood('wrong');
      setDragonSource(
        Math.random() > 0.5
          ? require('@/assets/images/Dragon8.png')
          : require('@/assets/images/Dragon9.png')
      );
    }
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          !!selectedOption && Math.abs(gesture.dx) > 5,
        onPanResponderMove: (_, gesture) => {
          if (!selectedOption) return;
          position.setValue({ x: gesture.dx, y: gesture.dy * 0.3 });
          const progress = Math.min(
            Math.abs(gesture.dx) / SWIPE_THRESHOLD,
            1
          );
          backScale.setValue(0.95 + progress * 0.05);
          backOpacity.setValue(0.7 + progress * 0.3);
        },
        onPanResponderRelease: (_, gesture) => {
          if (!selectedOption) {
            resetStack();
            return;
          }
          const shouldSwipe =
            Math.abs(gesture.dx) > SWIPE_THRESHOLD ||
            Math.abs(gesture.vx) > 0.7;
          if (shouldSwipe) {
            const direction = gesture.dx > 0 ? 1 : -1;
            Animated.timing(position, {
              toValue: { x: direction * screenWidth * 1.2, y: 0 },
              duration: 200,
              useNativeDriver: true,
            }).start(() => {
              handleNext(direction);
            });
          } else {
            Animated.spring(position, {
              toValue: { x: 0, y: 0 },
              useNativeDriver: true,
            }).start();
            Animated.spring(backScale, {
              toValue: 0.95,
              useNativeDriver: true,
            }).start();
            Animated.spring(backOpacity, {
              toValue: 0.7,
              useNativeDriver: true,
            }).start();
          }
        },
      }),
    [selectedOption]
  );

  const handleRestart = async () => {
    try {
      const shown = await showInterstitialAd();
      if (!shown) {
        loadInterstitialAd();
      }
    } catch (e) {
      // 광고 실패 시 바로 진행
    } finally {
      loadQuestions();
    }
  };

  useEffect(() => {
    resetStack();
  }, [currentIndex]);

  useEffect(() => {
    resetStack();
  }, [currentIndex]);

  const rotate = position.x.interpolate({
    inputRange: [-screenWidth, 0, screenWidth],
    outputRange: ['-10deg', '0deg', '10deg'],
    extrapolate: 'clamp',
  });
  const frontOpacity = position.x.interpolate({
    inputRange: [-screenWidth, 0, screenWidth],
    outputRange: [0.6, 1, 0.6],
    extrapolate: 'clamp',
  });

  return (
    <ImageBackground
      source={require('@/assets/images/backgraund1.png')}
      style={styles.backgroundImage}
      resizeMode="cover"
    >
      <HamburgerMenu />

      <View style={styles.overlay}>
        <View style={styles.progressContainer}>
          <Text style={styles.progressText}>
            <Text style={styles.progressHighlighted}>{score}</Text>
            <Text> / {questions.length || QUIZ_SIZE}</Text>
          </Text>
        </View>

        {loading ? (
          <View style={styles.centered}>
            <ActivityIndicator color="#2c1810" size="large" />
            <Text style={styles.loadingText}>문제를 불러오는 중...</Text>
          </View>
        ) : error ? (
          <View style={styles.centered}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.primaryButton} onPress={loadQuestions}>
              <Text style={styles.primaryButtonText}>다시 시도</Text>
            </TouchableOpacity>
          </View>
        ) : finished ? (
          <View style={styles.centered}>
            <View style={styles.resultCardFull}>
              <Text style={styles.resultTitle}>완료!</Text>
              <Text style={styles.resultText}>
                점수: {score} / {questions.length}
              </Text>
              <View style={styles.resultSeparator} />
              <TouchableOpacity style={styles.primaryButton} onPress={handleRestart}>
                <Text style={styles.primaryButtonText}>다시 풀기</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={async () => {
                  try {
                    const already = new Set(await getBookmarkedWordIds());
                    for (const id of correctWordIds) {
                      if (!already.has(id)) {
                        await toggleWordBookmark(id);
                      }
                    }
                    setBookmarkStatus('정답 단어가 북마크되었습니다.');
                  } catch (e) {
                    setBookmarkStatus('북마크 중 오류가 발생했습니다.');
                  }
                }}
              >
                <Text style={styles.secondaryButtonText}>
                  정답 단어 북마크
                </Text>
              </TouchableOpacity>
              {bookmarkStatus && (
                <Text style={styles.bookmarkStatus}>{bookmarkStatus}</Text>
              )}
            </View>
          </View>
        ) : currentQuestion ? (
          <View style={styles.deckWithDragon}>
            <View style={styles.deckArea}>
              {nextQuestion && (
                <Animated.View
                  key={nextQuestion.id}
                  pointerEvents="none"
                  style={[
                    styles.quizCard,
                    styles.backCard,
                    {
                      transform: [{ scale: backScale }],
                      opacity: backOpacity,
                    },
                  ]}
                >
                  <QuestionCard
                    question={nextQuestion}
                    selectedOption={null}
                    isHanjaPrompt={
                      nextQuestion.prompt &&
                      /[\u4E00-\u9FFF]/.test(nextQuestion.prompt)
                    }
                  />
                </Animated.View>
              )}

              <Animated.View
                key={currentQuestion.id}
                style={[
                  styles.quizCard,
                  {
                    transform: [
                      { translateX: position.x },
                      { translateY: position.y },
                      { rotate },
                    ],
                    opacity: frontOpacity,
                  },
                ]}
                {...(panResponder?.panHandlers as any)}
              >
              <QuestionCard
                question={currentQuestion}
                isHanjaPrompt={isHanjaPrompt}
                selectedOption={selectedOption}
                onSelect={handleSelect}
                onGradePress={() => setGradeSelectorVisible(true)}
                gradeLabel={gradeLabel}
              />
            </Animated.View>
          </View>

          <Image
              source={dragonSource}
              style={styles.dragon}
              resizeMode="contain"
            />
          </View>
        ) : (
          <View style={styles.centered}>
            <Text style={styles.errorText}>문제가 없습니다.</Text>
            <TouchableOpacity style={styles.primaryButton} onPress={loadQuestions}>
              <Text style={styles.primaryButtonText}>다시 시도</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {!isAdsRemoved && <AdBannerSafe adUnitId={getAdUnitId('banner')} />}

      <GradeSelector
        visible={isGradeSelectorVisible}
        selectedGrades={gradesToUse}
        onGradeChange={grades => {
          setSelectedGrades(grades);
        }}
        onConfirm={() => {
          setGradeSelectorVisible(false);
          loadQuestions();
        }}
        onClose={() => setGradeSelectorVisible(false)}
      />
    </ImageBackground>
  );
}

interface QuestionCardProps {
  question: QuizQuestion;
  isHanjaPrompt?: boolean;
  selectedOption?: string | null;
  onSelect?: (option: string) => void;
  onGradePress?: () => void;
  gradeLabel?: string;
}

const QuestionCard: React.FC<QuestionCardProps> = ({
  question,
  isHanjaPrompt,
  selectedOption,
  onSelect,
  onGradePress,
  gradeLabel,
}) => (
  <View style={styles.quizCardContent}>
    {onGradePress && (
      <TouchableOpacity style={styles.gradeBadge} onPress={onGradePress}>
        <Text style={styles.gradeBadgeText}>{gradeLabel || '급수'}</Text>
      </TouchableOpacity>
    )}
    <View style={styles.promptWrapper}>
      {/** 한글 설명일 때만 폰트 크기를 더 줄여서 줄바꿈을 부드럽게 처리 */} 
      <Text
        style={[
          styles.promptText,
          isHanjaPrompt && styles.promptTextHanja,
          !isHanjaPrompt &&
            /[가-힣]/.test(question.prompt) &&
            styles.promptTextKorean,
        ]}
        numberOfLines={2}
        adjustsFontSizeToFit
      >
        {question.prompt}
      </Text>
    </View>
    <View
      style={[
        styles.answerBox,
        selectedOption
          ? selectedOption === question.correctAnswer
            ? styles.answerBoxCorrect
            : styles.answerBoxWrong
          : styles.answerBoxEmpty,
      ]}
    >
      {selectedOption ? (
        <>
          <Text style={styles.detailPronunciation}>
            {question.word.pronunciation}
          </Text>
          <Text style={styles.detailMeaning}>{question.word.meaning}</Text>
          <Text style={styles.detailCharText} numberOfLines={1} adjustsFontSizeToFit>
            {question.word.characters
              .map(
                char =>
                  `${char.character} ${char.meaning} ${char.pronunciation}`
              )
              .join('   ')}
          </Text>
        </>
      ) : null}
    </View>
    <View style={styles.separator} />

    <ScrollView
      style={styles.optionsScroll}
      contentContainerStyle={styles.optionsContainer}
      showsVerticalScrollIndicator={false}
    >
      {question.options.map(option => {
        const isSelected = selectedOption === option;
        const isCorrect = question.correctAnswer === option;
        const showState = selectedOption !== null && selectedOption !== undefined;
        const optionStyle = [
          styles.optionButton,
          isSelected && styles.optionSelected,
          showState && isCorrect && styles.optionCorrect,
          showState && isSelected && !isCorrect && styles.optionWrong,
        ];
        return (
          <TouchableOpacity
            key={option}
            style={optionStyle}
            onPress={() => onSelect?.(option)}
            activeOpacity={0.85}
            disabled={selectedOption !== null}
          >
            <Text style={styles.optionText}>{option}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  </View>
);

const styles = StyleSheet.create({
  backgroundImage: {
    flex: 1,
    width: screenWidth,
    height: screenHeight,
  },
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  deckWithDragon: {
    alignItems: 'center',
  },
  deckArea: {
    width: 300,
    height: 440,
    position: 'relative',
  },
  quizCard: {
    position: 'absolute',
    width: 300,
    height: 440,
    alignSelf: 'center',
  },
  dragon: {
    width: 120,
    height: 120,
    alignSelf: 'center',
    marginTop: 16,
    marginBottom: 8,
    opacity: 0.9,
  },
  backCard: {
    top: 0,
    left: 0,
  },
  quizCardContent: {
    flex: 1,
    backgroundColor: '#faf8f5',
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: '#e8e6e3',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 6,
  },
  progressContainer: {
    position: 'absolute',
    top: 60,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8f6f2',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    zIndex: 10,
  },
  progressText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#2c1810',
  },
  progressHighlighted: {
    color: '#4CAF50',
  },
  promptText: {
    fontSize: 36,
    fontWeight: '700',
    color: '#2c1810',
    marginBottom: 2,
    textAlign: 'center',
    lineHeight: 42,
    paddingHorizontal: 6,
  },
  promptTextHanja: {
    fontSize: 48,
    lineHeight: 52,
  },
  promptTextKorean: {
    fontSize: 26,
    lineHeight: 32,
    paddingHorizontal: 8,
  },
  promptWrapper: {
    minHeight: 100,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingTop: 8,
  },
  optionsScroll: {
    flex: 1,
  },
  separator: {
    height: 1,
    backgroundColor: '#E0E0E0',
    marginVertical: 8,
  },
  resultSeparator: {
    height: 1,
    backgroundColor: '#E0E0E0',
    marginVertical: 16,
    alignSelf: 'stretch',
  },
  optionsContainer: {
    gap: 10,
    paddingBottom: 12,
  },
  optionButton: {
    backgroundColor: '#f8f6f2',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#d4d0c7',
  },
  optionSelected: {
    borderColor: '#8b7355',
    backgroundColor: '#f0ede8',
  },
  optionCorrect: {
    borderColor: '#4CAF50',
    backgroundColor: '#e7f6e9',
  },
  optionWrong: {
    borderColor: '#d9534f',
    backgroundColor: '#fcebea',
  },
  gradeBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: '#2c1810',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 12,
    zIndex: 5,
  },
  gradeBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  optionText: {
    fontSize: 16,
    color: '#2c1810',
    textAlign: 'center',
  },
  primaryButton: {
    backgroundColor: '#8b7355',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  primaryButtonText: {
    color: '#f8f6f2',
    fontSize: 16,
    fontWeight: '700',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 24,
  },
  loadingText: {
    color: '#f8f6f2',
    marginTop: 8,
  },
  errorText: {
    color: '#f8f6f2',
    textAlign: 'center',
  },
  resultTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#2c1810',
  },
  resultText: {
    fontSize: 18,
    color: '#2c1810',
  },
  resultCard: {
    width: 300,
    paddingVertical: 30,
    paddingHorizontal: 20,
    backgroundColor: '#faf8f5',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e8e6e3',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 6,
    alignItems: 'center',
    gap: 12,
  },
  resultCardFull: {
    width: 300,
    height: 440,
    backgroundColor: '#faf8f5',
    borderRadius: 20,
    paddingHorizontal: 24,
    paddingVertical: 30,
    borderWidth: 1,
    borderColor: '#e8e6e3',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 6,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  answerBox: {
    minHeight: 100,
    marginBottom: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e8e0d6',
    backgroundColor: '#f5f1e9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  answerBoxCorrect: {},
  answerBoxWrong: {},
  answerBoxEmpty: {},
  detailPronunciation: {
    fontSize: 18,
    fontWeight: '700',
    color: '#2c1810',
    marginBottom: 4,
  },
  detailMeaning: {
    fontSize: 16,
    color: '#2c1810',
    marginBottom: 8,
  },
  detailCharText: {
    fontSize: 13,
    color: '#4a3a2a',
    textAlign: 'center',
  },
  bookmarkStatus: {
    fontSize: 12,
    color: '#2c1810',
  },
  secondaryButton: {
    backgroundColor: '#f0ede8',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#d4d0c7',
  },
  secondaryButtonText: {
    color: '#5a4f3a',
    fontSize: 14,
    fontWeight: '700',
  },
});
