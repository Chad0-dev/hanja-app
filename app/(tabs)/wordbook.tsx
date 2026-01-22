import { AdBannerSafe, IconSymbol, getAdUnitId } from '@/src/components';
import { AppColors } from '@/src/constants/AppColors';
import { characterData } from '@/src/data/characterData';
import { fourCharacterIdioms } from '@/src/data/fourCharacterIdioms';
import wordDataJson from '@/src/data/wordData.json';
import {
  getBookmarkedWordIds,
  toggleWordBookmark,
} from '@/src/database/hanjaDB';
import { HanjaCharacter, HanjaGrade, HanjaWordCard } from '@/src/types';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Dimensions,
  FlatList,
  ImageBackground,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAppStore } from '@/src/stores/useAppStore';

const { width } = Dimensions.get('window');
const CARD_WIDTH = (width - 80) / 4;
const IDIOM_CARD_WIDTH = (width - 80) / 3;

type TabType = 'characters' | 'words' | 'idioms';

type SelectedGrade = HanjaGrade | '전체';

const wordData = wordDataJson as HanjaWordCard[];

export default function WordbookScreen() {
  const [activeTab, setActiveTab] = useState<TabType>('words');
  const [selectedGrade, setSelectedGrade] = useState<SelectedGrade>('전체');
  const [showGradeDropdown, setShowGradeDropdown] = useState(false);
  const [words, setWords] = useState<HanjaWordCard[]>([]);
  const [characters, setCharacters] = useState<HanjaCharacter[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [bookmarkedWords, setBookmarkedWords] = useState<Set<string>>(
    new Set()
  );
  const [studyCard, setStudyCard] = useState<HanjaWordCard | null>(null);
  const [isStudyModalVisible, setStudyModalVisible] = useState(false);
  const [studyBookmarked, setStudyBookmarked] = useState(false);
  const bookmarkedIdiomIds = useAppStore(state => state.bookmarkedIdiomIds);

  const grades: SelectedGrade[] = ['전체', '8급', '7급', '6급', '5급', '4급', '3급'];
  const characterMap = React.useMemo(() => {
    const map = new Map<string, HanjaCharacter>();
    characterData.forEach(char => map.set(char.character, char));
    return map;
  }, []);

  // 북마크 상태 로드 (최적화된 버전)
  const loadBookmarkStates = async (wordList: HanjaWordCard[]) => {
    try {
      // 모든 북마크된 단어 ID를 한 번에 가져오기
      const allBookmarkedIds = await getBookmarkedWordIds();

      // 현재 단어 목록에서 북마크된 것들만 필터링
      const currentPageBookmarkedIds = wordList
        .filter(word => allBookmarkedIds.includes(word.id))
        .map(word => word.id);

      setBookmarkedWords(new Set(currentPageBookmarkedIds));
    } catch (error) {
      console.error('북마크 상태 로드 실패:', error);
      setBookmarkedWords(new Set());
    }
  };

  // 북마크 토글
  const handleToggleBookmark = async (wordId: string) => {
    try {
      const newBookmarkState = await toggleWordBookmark(wordId);

      setBookmarkedWords(prev => {
        const newSet = new Set(prev);
        if (newBookmarkState) {
          newSet.add(wordId);
        } else {
          newSet.delete(wordId);
        }
        return newSet;
      });
    } catch (error) {
      console.error('북마크 토글 실패:', error);
    }
  };

  // 급수별 데이터 로드
  const loadData = async (grade: SelectedGrade) => {
    setLoading(true);
    try {
      // 직접 데이터에서 해당 급수 필터링
      const wordsData =
        grade === '전체' ? wordData : wordData.filter(word => word.grade === grade);

      setWords(wordsData);

      // 북마크 상태 로드
      await loadBookmarkStates(wordsData);

      // 단어들에서 한자 추출 (중복 제거)
      const charactersMap = new Map<string, HanjaCharacter>();
      wordsData.forEach(word => {
        word.characters.forEach(char => {
          if (!charactersMap.has(char.character)) {
            charactersMap.set(char.character, char);
          }
        });
      });

      const extractedCharacters = Array.from(charactersMap.values());
      // 한자를 가나다 순(pronunciation 기준)으로 정렬
      extractedCharacters.sort((a, b) =>
        a.pronunciation.localeCompare(b.pronunciation, 'ko')
      );
      setCharacters(extractedCharacters);
    } catch (error) {
      // 데이터 로드 실패 시 빈 배열로 설정
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(selectedGrade);
  }, [selectedGrade]);

  // 페이지가 포커스될 때마다 북마크 상태 새로고침
  useFocusEffect(
    useCallback(() => {
      if (words.length > 0) {
        loadBookmarkStates(words);
      }
    }, [words])
  );

  const filteredIdioms = React.useMemo(() => {
    return fourCharacterIdioms
      .filter(idiom => selectedGrade === '전체' || idiom.grade === selectedGrade)
      .map(idiom => ({
        ...idiom,
        characters: idiom.characters.map((char, index) => {
          const base = characterMap.get(char);
          if (base) {
            return {
              ...base,
              id: `${base.id}_${idiom.id}_${index}`,
            };
          }
          return {
            id: `custom_${idiom.id}_${index}`,
            character: char,
            pronunciation: '',
            meaning: '',
            strokeCount: 0,
            radical: '',
            radicalName: '',
            radicalStrokes: 0,
          };
        }),
      }));
  }, [characterMap, selectedGrade]);

  const filteredIdiomsWithSearch = React.useMemo(() => {
    if (!searchQuery) return filteredIdioms;
    const query = searchQuery.toLowerCase();
    return filteredIdioms.filter(idiom =>
      idiom.word.includes(query) ||
      idiom.pronunciation.toLowerCase().includes(query) ||
      idiom.meaning.toLowerCase().includes(query)
    );
  }, [filteredIdioms, searchQuery]);

  // 한자가 북마크된 단어에 포함되는지 확인
  const isCharacterBookmarked = (characterId: string): boolean => {
    return words.some(
      word =>
        bookmarkedWords.has(word.id) &&
        word.characters.some(char => char.id === characterId)
    );
  };

  const renderCharacterCard = ({ item }: { item: HanjaCharacter }) => {
    const isBookmarked = isCharacterBookmarked(item.id);
    const handlePress = () => {
      const pseudoCard: HanjaWordCard = {
        id: item.id,
        word: item.character,
        pronunciation: item.pronunciation,
        meaning: item.meaning,
        grade: selectedGrade === '전체' ? '8급' : selectedGrade,
        isMemorized: false,
        characters: [item],
        relatedWords: { leftSwipe: [], rightSwipe: [] },
      };
      setStudyCard(pseudoCard);
      setStudyModalVisible(true);
    };

    return (
      <TouchableOpacity
        style={[
          styles.card,
          isBookmarked ? styles.favoriteCard : styles.normalCard,
        ]}
        onPress={handlePress}
      >
        <Text
          style={[styles.cardCharacter, isBookmarked && styles.favoriteText]}
        >
          {item.character}
        </Text>
        <Text
          style={[styles.cardMeaning, isBookmarked && styles.favoriteSubText]}
          numberOfLines={1}
        >
          {item.meaning} {item.pronunciation}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderWordCard = ({ item }: { item: HanjaWordCard }) => {
    const isBookmarked = bookmarkedWords.has(item.id);
    const handlePress = () => {
      setStudyCard(item);
      setStudyBookmarked(isBookmarked);
      setStudyModalVisible(true);
    };

    return (
      <TouchableOpacity
        style={[
          styles.card,
          isBookmarked ? styles.favoriteCard : styles.normalCard,
        ]}
        onPress={handlePress}
      >
        <Text
          style={[
            styles.cardWord,
            item.word.length >= 3 && styles.cardWordLong,
            isBookmarked && styles.favoriteText,
          ]}
        >
          {item.word}
        </Text>
        <Text
          style={[
            styles.cardPronunciation,
            isBookmarked && styles.favoriteSubText,
          ]}
        >
          {item.pronunciation}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <ImageBackground
      source={require('@/assets/images/backgraund1.png')}
      style={styles.backgroundImage}
      resizeMode="cover"
    >
      <View style={styles.container}>
        {/* 탭 선택 */}
        <View style={styles.tabContainer}>
          {[
            { key: 'words', label: '단어' },
            { key: 'characters', label: '한자' },
            { key: 'idioms', label: '사자성어' },
          ].map(tab => (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tab, activeTab === tab.key && styles.activeTab]}
              onPress={() => setActiveTab(tab.key as TabType)}
            >
              <Text
                style={[
                  styles.tabText,
                  activeTab === tab.key && styles.activeTabText,
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* 급수 선택 드롭다운과 검색창 */}
        <View style={styles.gradeSection}>
          <TouchableOpacity
            style={styles.gradeDropdownButton}
            onPress={() => setShowGradeDropdown(!showGradeDropdown)}
          >
            <Text style={styles.gradeDropdownText}>{selectedGrade} ▼</Text>
          </TouchableOpacity>

          <TextInput
            style={styles.searchInput}
            placeholder="檢索"
            placeholderTextColor={AppColors.inkLight}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />

          {showGradeDropdown && (
            <View style={styles.gradeDropdown}>
              {grades.map(grade => (
                <TouchableOpacity
                  key={grade}
                  style={[
                    styles.gradeOption,
                    selectedGrade === grade && styles.selectedGradeOption,
                  ]}
                  onPress={() => {
                    setSelectedGrade(grade);
                    setShowGradeDropdown(false);
                  }}
                >
                  <Text
                    style={[
                      styles.gradeOptionText,
                      selectedGrade === grade && styles.selectedGradeOptionText,
                    ]}
                  >
                    {grade}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* 카드 그리드 */}
        {loading ? (
          <View style={styles.loadingContainer}>
            <Text style={styles.loadingText}>데이터를 불러오는 중...</Text>
          </View>
        ) : activeTab === 'idioms' && filteredIdiomsWithSearch.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>사자성어가 없습니다</Text>
            <Text style={styles.emptySubText}>다른 급수를 선택해보세요</Text>
          </View>
        ) : (activeTab === 'characters' ? characters : words).length === 0 &&
          activeTab !== 'idioms' ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>
              {activeTab === 'characters'
                ? '한자가 없습니다'
                : '단어가 없습니다'}
            </Text>
            <Text style={styles.emptySubText}>
              데이터베이스를 확인하거나 앱을 재시작해보세요
            </Text>
          </View>
        ) : activeTab === 'characters' ? (
          <FlatList
            key="character-grid"
            data={characters.filter(item => {
              if (!searchQuery) return true;
              const query = searchQuery.toLowerCase();
              return (
                item.character.includes(query) ||
                item.pronunciation.toLowerCase().includes(query) ||
                item.meaning.toLowerCase().includes(query)
              );
            })}
            renderItem={renderCharacterCard}
            keyExtractor={item => item.id}
            numColumns={4}
            contentContainerStyle={styles.gridContainer}
            showsVerticalScrollIndicator={false}
            refreshing={loading}
            onRefresh={() => loadData(selectedGrade)}
          />
        ) : activeTab === 'idioms' ? (
          <FlatList
            key="idiom-grid"
            data={filteredIdiomsWithSearch}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[
                  styles.idiomCard,
                  bookmarkedIdiomIds.includes(item.id)
                    ? styles.favoriteCard
                    : styles.normalCard,
                ]}
                onPress={() => {
                  const idiomCard: HanjaWordCard = {
                    id: item.id,
                    word: item.word,
                    pronunciation: item.pronunciation,
                    meaning: item.meaning,
                    grade: item.grade,
                    isMemorized: false,
                    characters: item.characters,
                    relatedWords: { leftSwipe: [], rightSwipe: [] },
                  };
                  setStudyCard(idiomCard);
                  setStudyModalVisible(true);
                }}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.idiomWord,
                    bookmarkedIdiomIds.includes(item.id) &&
                      styles.favoriteText,
                  ]}
                >
                  {item.word}
                </Text>
                <Text
                  style={[
                    styles.idiomPronunciation,
                    bookmarkedIdiomIds.includes(item.id) &&
                      styles.favoriteSubText,
                  ]}
                >
                  {item.pronunciation}
                </Text>
              </TouchableOpacity>
            )}
            keyExtractor={item => item.id}
            numColumns={3}
            columnWrapperStyle={styles.idiomRow}
            contentContainerStyle={styles.idiomGrid}
            showsVerticalScrollIndicator={false}
            refreshing={loading}
            onRefresh={() => loadData(selectedGrade)}
          />
        ) : (
          <FlatList
            key="word-grid"
            data={words.filter(item => {
              if (!searchQuery) return true;
              const query = searchQuery.toLowerCase();
              return (
                item.word.includes(query) ||
                item.pronunciation.toLowerCase().includes(query) ||
                item.meaning.toLowerCase().includes(query)
              );
            })}
            renderItem={renderWordCard}
            keyExtractor={item => item.id}
            numColumns={4}
            contentContainerStyle={styles.gridContainer}
            showsVerticalScrollIndicator={false}
            refreshing={loading}
            onRefresh={() => loadData(selectedGrade)}
          />
        )}
      </View>

      {/* 하단 광고 배너 - 안전한 AdMob 배너 */}
      <AdBannerSafe adUnitId={getAdUnitId('banner')} />

      <Modal
        visible={isStudyModalVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setStudyModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPressOut={() => setStudyModalVisible(false)}
        >
          <View style={styles.modalCard}>
            {studyCard && (
              <View style={styles.modalContent}>
                <TouchableOpacity
                  style={[
                    styles.bookmarkIconWrapper,
                    studyBookmarked && styles.bookmarkIconWrapperActive,
                  ]}
                  onPress={async () => {
                    try {
                      const newState = await toggleWordBookmark(studyCard.id);
                      setStudyBookmarked(newState);
                      // 리스트 상태도 동기화
                      setBookmarkedWords(prev => {
                        const next = new Set(prev);
                        if (newState) next.add(studyCard.id);
                        else next.delete(studyCard.id);
                        return next;
                      });
                    } catch (e) {
                      // ignore
                    }
                  }}
                >
                  <IconSymbol
                    size={22}
                    name="book.fill"
                    color={
                      studyBookmarked
                        ? AppColors.brown
                        : 'rgba(44, 24, 16, 0.4)'
                    }
                  />
                </TouchableOpacity>
                <Text style={styles.modalWord}>{studyCard.word}</Text>
                <Text style={styles.modalPronunciation}>
                  {studyCard.pronunciation}
                </Text>
                <Text style={styles.modalMeaning}>{studyCard.meaning}</Text>
                <View style={styles.modalSeparator} />
                <Text style={styles.modalChars}>
                  {studyCard.characters
                    .map(
                      char =>
                        `${char.character} ${char.meaning} ${char.pronunciation}`
                    )
                    .join('   ')}
                </Text>
              </View>
            )}
          </View>
        </TouchableOpacity>
      </Modal>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  backgroundImage: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  container: {
    flex: 1,
    paddingTop: 60,
    paddingHorizontal: 12,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: AppColors.primaryLight,
    borderRadius: 25,
    padding: 4,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: AppColors.beige,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 20,
  },
  activeTab: {
    backgroundColor: AppColors.brown,
  },
  tabText: {
    fontSize: 16,
    fontWeight: '600',
    color: AppColors.inkLight,
  },
  activeTabText: {
    color: AppColors.primary,
  },
  gradeSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    position: 'relative',
    marginBottom: 15,
  },
  gradeDropdownButton: {
    backgroundColor: AppColors.primaryLight,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: AppColors.beige,
    alignSelf: 'flex-start',
  },
  gradeDropdownText: {
    fontSize: 16,
    fontWeight: '600',
    color: AppColors.ink,
  },
  gradeDropdown: {
    position: 'absolute',
    top: 50,
    left: 0,
    backgroundColor: AppColors.primary,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: AppColors.beige,
    shadowColor: AppColors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 1000,
  },
  gradeOption: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: AppColors.beigeLight,
  },
  selectedGradeOption: {
    backgroundColor: AppColors.beigeLight,
  },
  gradeOptionText: {
    fontSize: 16,
    color: AppColors.inkLight,
  },
  selectedGradeOptionText: {
    fontWeight: '600',
    color: AppColors.ink,
  },
  statsContainer: {
    marginBottom: 15,
  },
  statsText: {
    fontSize: 14,
    color: AppColors.inkLight,
    textAlign: 'center',
  },
  gridContainer: {
    paddingBottom: 100,
    paddingHorizontal: 8,
  },
  idiomGrid: {
    paddingBottom: 120,
    paddingHorizontal: 8,
    gap: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: 300,
    backgroundColor: '#faf8f5',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: AppColors.beige,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 10,
  },
  modalClose: {
    position: 'absolute',
    top: 10,
    right: 10,
    zIndex: 10,
  },
  modalCloseText: {
    fontSize: 16,
    color: AppColors.ink,
  },
  modalContent: {
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
  },
  modalWord: {
    fontSize: 28,
    fontWeight: '800',
    color: AppColors.ink,
  },
  modalPronunciation: {
    fontSize: 18,
    fontWeight: '600',
    color: AppColors.ink,
  },
  modalMeaning: {
    fontSize: 16,
    color: AppColors.inkLight,
    textAlign: 'center',
    lineHeight: 22,
  },
  modalSeparator: {
    width: '100%',
    height: 1,
    backgroundColor: AppColors.beige,
    marginVertical: 8,
  },
  modalChars: {
    fontSize: 13,
    color: AppColors.inkLight,
    textAlign: 'center',
    lineHeight: 18,
  },
  idiomRow: {
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  idiomCard: {
    width: IDIOM_CARD_WIDTH,
    borderRadius: 18,
    paddingVertical: 18,
    paddingHorizontal: 14,
    borderWidth: 1,
    shadowColor: AppColors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 5,
  },
  idiomWord: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    color: AppColors.ink,
    marginBottom: 6,
  },
  idiomPronunciation: {
    fontSize: 14,
    textAlign: 'center',
    color: AppColors.inkLight,
    marginBottom: 8,
  },
  card: {
    width: CARD_WIDTH,
    height: 100,
    margin: 4,
    borderRadius: 15,
    padding: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  normalCard: {
    backgroundColor: AppColors.primaryDark,
    borderColor: AppColors.beige,
    opacity: 0.7,
  },
  favoriteCard: {
    backgroundColor: AppColors.primary,
    borderColor: AppColors.brown,
    opacity: 1,
    shadowColor: AppColors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },

  cardCharacter: {
    fontSize: 32,
    fontWeight: 'bold',
    color: AppColors.inkLight,
    marginBottom: 8,
    textAlign: 'center',
  },
  cardPronunciation: {
    fontSize: 12,
    color: AppColors.inkLight,
    marginBottom: 2,
  },
  cardMeaning: {
    fontSize: 11,
    color: AppColors.inkLight,
    textAlign: 'center',
    lineHeight: 16,
  },

  cardWord: {
    fontSize: 22,
    fontWeight: 'bold',
    color: AppColors.inkLight,
    marginBottom: 10,
    textAlign: 'center',
  },
  cardWordLong: {
    fontSize: 18,
  },
  favoriteText: {
    color: AppColors.ink,
  },
  favoriteSubText: {
    color: AppColors.inkLight,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  loadingText: {
    fontSize: 16,
    color: AppColors.inkLight,
    textAlign: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: AppColors.ink,
    textAlign: 'center',
    marginBottom: 8,
  },
  emptySubText: {
    fontSize: 14,
    color: AppColors.inkLight,
    textAlign: 'center',
    lineHeight: 20,
  },
  searchInput: {
    flex: 1,
    backgroundColor: AppColors.primaryLight,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: AppColors.beige,
    fontSize: 16,
    color: AppColors.ink,
  },

  bookmarkIconWrapper: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: '#f8f6f2',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  bookmarkIconWrapperActive: {
  },
  bookmarkIconText: {
    fontSize: 16,
    color: AppColors.inkLight,
  },
  bookmarkIconTextActive: {
    color: AppColors.brown,
  },
});
