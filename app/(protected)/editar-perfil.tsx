import { useAuth } from "@/hooks/useAuth";
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  KeyboardTypeOptions,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import api, { API_URL } from '../../services/api';

interface InputGroupProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  iconName: keyof typeof Ionicons.glyphMap;
  keyboardType?: KeyboardTypeOptions;
  editable?: boolean;
  placeholder?: string;
  maxLength?: number;
}

interface NovaFoto {
  uri: string;
  name: string;
  type: 'image/jpeg' | 'image/png' | 'image/webp';
}

const TIPOS_PERFIL = [
  { id: 1, label: 'Aluno' },
  { id: 2, label: 'Docente' },
  { id: 3, label: 'Funcionário' },
  { id: 4, label: 'Outro' },
] as const;

const MAX_FOTO_BYTES = 5 * 1024 * 1024;

function normalizarFormatoImagem(
  asset: ImagePicker.ImagePickerAsset
): { type: NovaFoto['type']; ext: string } | null {
  const mime = asset.mimeType?.toLowerCase().trim();
  if (mime) {
    if (mime === 'image/jpeg' || mime === 'image/jpg') {
      return { type: 'image/jpeg', ext: 'jpg' };
    }
    if (mime === 'image/png') {
      return { type: 'image/png', ext: 'png' };
    }
    if (mime === 'image/webp') {
      return { type: 'image/webp', ext: 'webp' };
    }
    return null;
  }

  const dataMatch = /^data:(image\/[a-z0-9.+-]+);/i.exec(asset.uri);
  if (dataMatch) {
    const dataMime = dataMatch[1].toLowerCase();
    if (dataMime === 'image/jpeg' || dataMime === 'image/jpg') return { type: 'image/jpeg', ext: 'jpg' };
    if (dataMime === 'image/png') return { type: 'image/png', ext: 'png' };
    if (dataMime === 'image/webp') return { type: 'image/webp', ext: 'webp' };
    return null;
  }

  const origemNome = (asset.fileName || asset.uri.split('?')[0] || '').toLowerCase();
  const ext = origemNome.split('.').pop();
  if (ext === 'jpg' || ext === 'jpeg') return { type: 'image/jpeg', ext: 'jpg' };
  if (ext === 'png') return { type: 'image/png', ext: 'png' };
  if (ext === 'webp') return { type: 'image/webp', ext: 'webp' };

  return null;
}

const InputGroup = ({
  label,
  value,
  onChangeText,
  iconName,
  keyboardType = 'default',
  editable = true,
  placeholder,
  maxLength,
}: InputGroupProps) => (
  <View style={styles.inputGroupContainer}>
    <Text style={styles.label}>{label}</Text>
    <View style={styles.inputWrapper}>
      <Ionicons name={iconName} size={15} color="#7a94aa" style={styles.inputIcon} />
      <TextInput
        style={[styles.inp, !editable && styles.inputDisabled]}
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        editable={editable}
        placeholder={placeholder}
        placeholderTextColor="#9bb0c4"
        maxLength={maxLength}
      />
    </View>
  </View>
);

export default function EditarPerfil() {
  const { user, refreshUser } = useAuth();
  const [nome, setNome] = useState('');
  const [telemovel, setTelemovel] = useState('');
  const [tipoUser, setTipoUser] = useState<number | null>(null);
  const [modalTipoUser, setModalTipoUser] = useState(false);
  const [curso, setCurso] = useState('');
  const [numero, setNumero] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [novaFoto, setNovaFoto] = useState<NovaFoto | null>(null);
  const [loading, setLoading] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const mostrarAlerta = (titulo: string, mensagem: string, aoFechar?: () => void) => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') {
        window.alert(`${titulo}\n\n${mensagem}`);
      }
      aoFechar?.();
      return;
    }
    Alert.alert(
      titulo,
      mensagem,
      aoFechar ? [{ text: 'OK', onPress: aoFechar }] : [{ text: 'OK' }]
    );
  };

  const carregarDados = useCallback(() => {
    if (!user) return;
    try {
      setNome(user.name || '');
      setTelemovel(user.phone?.toString() || '');
      const tipoAtual = Number(user.tipo_user);
      setTipoUser([1, 2, 3, 4].includes(tipoAtual) ? tipoAtual : null);
      setCurso(user.curso || '');
      setNumero(user.n_aluno?.toString() || '');
      setNovaFoto(null);

      if (user.image) {
        const caminhoImagem = user.image.startsWith('/') ? user.image.substring(1) : user.image;
        setImageUri(`${API_URL}/${caminhoImagem}`);
      } else {
        setImageUri(null);
      }
    } catch (error) {
      console.log('Erro ao carregar perfil:', error);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useFocusEffect(carregarDados);

  const escolherImagem = async () => {
    try {
      if (Platform.OS !== 'web') {
        const permissao = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (permissao.status !== 'granted') {
          mostrarAlerta('Permissão necessária', 'Precisamos de acesso às tuas fotografias para alterar a foto de perfil.');
          return;
        }
      }

      const resultado = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!resultado.canceled && resultado.assets && resultado.assets.length > 0) {
        const asset = resultado.assets[0];
        const formato = normalizarFormatoImagem(asset);

        if (!formato) {
          mostrarAlerta(
            'Formato não suportado',
            'A fotografia de perfil deve estar em formato JPG, PNG ou WEBP.'
          );
          return;
        }

        if (asset.fileSize && asset.fileSize > MAX_FOTO_BYTES) {
          mostrarAlerta(
            'Imagem demasiado grande',
            'A fotografia de perfil não pode ultrapassar 5 MB.'
          );
          return;
        }

        setImageUri(asset.uri);
        setNovaFoto({
          uri: asset.uri,
          name: `perfil.${formato.ext}`,
          type: formato.type,
        });
      }
    } catch {
      mostrarAlerta('Erro', 'Ocorreu um problema ao tentar abrir a galeria.');
    }
  };

  const extrairMensagemErroApi = (error: any): string => {
    const res = error?.response;
    if (!res) {
      return 'Não foi possível ligar ao servidor. Verifica a tua ligação à rede.';
    }
    if (res.status === 413) {
      return 'A fotografia de perfil excede o limite máximo de 5 MB.';
    }
    if (res.data?.errors && typeof res.data.errors === 'object') {
      const mensagens = Object.values(res.data.errors).flat().filter(Boolean) as string[];
      if (mensagens.length > 0) {
        return mensagens[0];
      }
    }
    if (typeof res.data?.message === 'string' && res.data.message !== 'The given data was invalid.') {
      return res.data.message;
    }
    return 'Não foi possível guardar as alterações. Verifica os dados introduzidos.';
  };

  const guardarAlteracoes = async () => {
    const nomeLimpo = nome.trim();
    const telemovelLimpo = telemovel.trim();
    const cursoLimpo = curso.trim();
    const numeroLimpo = numero.trim();

    if (!nomeLimpo) {
      mostrarAlerta('Aviso', 'Por favor, indica o teu nome.');
      return;
    }

    if (!/^[0-9]{9}$/.test(telemovelLimpo)) {
      mostrarAlerta('Aviso', 'O número de telemóvel deve conter exatamente 9 dígitos.', () => {
        setTelemovel(user?.phone?.toString() || '');
      });
      return;
    }

    if (!tipoUser) {
      mostrarAlerta('Aviso', 'Escolhe o teu tipo de utilizador.');
      return;
    }

    if (tipoUser === 1 && (!cursoLimpo || !numeroLimpo)) {
      mostrarAlerta('Aviso', 'O curso e o número são obrigatórios para alunos.');
      return;
    }

    setGuardando(true);
    try {
      const formData = new FormData();
      formData.append('name', nomeLimpo);
      formData.append('phone', telemovelLimpo);
      formData.append('tipo_user', String(tipoUser));
      formData.append('curso', cursoLimpo);
      formData.append('n_aluno', numeroLimpo);

      if (novaFoto) {
        if (Platform.OS === 'web') {
          const respostaBlob = await fetch(novaFoto.uri);
          const blob = await respostaBlob.blob();
          if (blob.size > MAX_FOTO_BYTES) {
            mostrarAlerta('Imagem demasiado grande', 'A fotografia de perfil não pode ultrapassar 5 MB.');
            setGuardando(false);
            return;
          }
          const ficheiroNormalizado = new Blob([blob], { type: novaFoto.type });
          formData.append('image', ficheiroNormalizado, novaFoto.name);
        } else {
          formData.append('image', {
            uri: novaFoto.uri,
            name: novaFoto.name,
            type: novaFoto.type,
          } as any);
        }
      }

      const config = Platform.OS === 'web'
        ? undefined
        : { headers: { 'Content-Type': 'multipart/form-data' } };

      const response = await api.post('/perfil/edit', formData, config);

      if (response.data.status === 'success') {
        await refreshUser();
        mostrarAlerta('Sucesso', 'Perfil atualizado com sucesso!', () => router.back());
      }
    } catch (error: any) {
      mostrarAlerta('Erro ao atualizar perfil', extrairMensagemErroApi(error));
    } finally {
      setGuardando(false);
    }
  };

  const getIniciais = () => {
    if (!nome) return 'LI';
    const partes = nome.trim().split(' ');
    if (partes.length > 1) return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
    return nome.substring(0, 2).toUpperCase();
  };

  const tipoSelecionadoLabel = TIPOS_PERFIL.find((t) => t.id === tipoUser)?.label;

  if (loading) {
    return (
      <View style={styles.containerLoading}>
        <ActivityIndicator size="large" color="#065294" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={styles.header}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
              <Ionicons name="arrow-back" size={24} color="#0d1f30" />
            </TouchableOpacity>
            <View>
              <Text style={styles.headerTitle}>Editar Perfil</Text>
              <Text style={styles.headerSubtitle}>Altera os dados da tua conta</Text>
            </View>
          </View>
        </View>

        <View style={styles.corpoConteudo}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.fotoContainer}>
              <View style={styles.avatarWrapper}>
                <TouchableOpacity onPress={escolherImagem} activeOpacity={0.8}>
                  <View style={styles.avatarBig}>
                    {imageUri ? (
                      <Image source={{ uri: imageUri }} style={styles.imageAvatar} />
                    ) : (
                      <Text style={styles.avatarTextBig}>{getIniciais()}</Text>
                    )}
                  </View>
                </TouchableOpacity>
                <TouchableOpacity style={styles.changePhotoButton} onPress={escolherImagem}>
                  <Ionicons name="camera" size={18} color="#FFF" />
                </TouchableOpacity>
              </View>
              <Text style={styles.fotoAjuda}>JPG, PNG ou WEBP · até 5 MB</Text>
            </View>

            <View style={styles.containerFormulario}>
              <View style={styles.formContainer}>
                <InputGroup
                  label="Nome Completo"
                  value={nome}
                  onChangeText={setNome}
                  iconName="person-outline"
                  placeholder="Ex: João Silva"
                />
                <InputGroup
                  label="Telemóvel"
                  value={telemovel}
                  onChangeText={setTelemovel}
                  iconName="call-outline"
                  keyboardType="phone-pad"
                  placeholder="9 dígitos"
                  maxLength={9}
                />

                {/* Seletor Tipo de Utilizador (1..4) */}
                <View style={styles.inputGroupContainer}>
                  <Text style={styles.label}>Tipo de Utilizador</Text>
                  <TouchableOpacity
                    style={styles.inputWrapper}
                    onPress={() => setModalTipoUser(true)}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="people-outline" size={15} color="#7a94aa" style={styles.inputIcon} />
                    <View style={styles.inpSelect}>
                      <Text style={tipoSelecionadoLabel ? styles.selectText : styles.selectPlaceholder}>
                        {tipoSelecionadoLabel || 'Escolhe o tipo...'}
                      </Text>
                    </View>
                    <Ionicons name="chevron-down" size={16} color="#7a94aa" style={styles.inputIconRight} />
                  </TouchableOpacity>
                </View>

                <InputGroup
                  label="Curso"
                  value={curso}
                  onChangeText={setCurso}
                  iconName="school-outline"
                  placeholder="Ex: Engenharia Informática"
                />
                <InputGroup
                  label={tipoUser && tipoUser !== 1 ? 'Número' : 'Número de Aluno'}
                  value={numero}
                  onChangeText={setNumero}
                  iconName="id-card-outline"
                  placeholder="Ex: 12345"
                />

                {tipoUser !== null && (
                  <View style={styles.notaTipoContainer}>
                    <Ionicons name="information-circle-outline" size={17} color="#00796B" />
                    <Text style={styles.notaTipoTexto}>
                      {tipoUser === 1
                        ? 'O curso e o número são obrigatórios para alunos fazerem reservas.'
                        : 'O curso e o número são opcionais para o teu tipo de utilizador.'}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={styles.btnGuardar} onPress={guardarAlteracoes} disabled={guardando}>
              {guardando ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <Text style={styles.btnGuardarText}>Guardar Alterações</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Modal Tipo de Utilizador */}
      <Modal
        visible={modalTipoUser}
        transparent
        animationType="fade"
        onRequestClose={() => setModalTipoUser(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Tipo de Utilizador</Text>
            {TIPOS_PERFIL.map((opcao) => {
              const ativo = tipoUser === opcao.id;
              return (
                <TouchableOpacity
                  key={opcao.id}
                  style={styles.modalOpcao}
                  onPress={() => {
                    setTipoUser(opcao.id);
                    setModalTipoUser(false);
                  }}
                >
                  <Text style={[styles.modalOpcaoText, ativo && styles.modalOpcaoAtiva]}>
                    {opcao.label}
                  </Text>
                  {ativo && <Ionicons name="checkmark-circle" size={20} color="#00a385" />}
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity style={styles.modalCancelar} onPress={() => setModalTipoUser(false)}>
              <Text style={styles.modalCancelarText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#ffffff' },
  header: { backgroundColor: '#fff', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 13 },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#0d1f30' },
  headerSubtitle: { fontSize: 12, color: '#5a7590', marginTop: 2 },
  backButton: { marginRight: 4, justifyContent: 'center', alignItems: 'center' },

  corpoConteudo: { flex: 1, backgroundColor: '#f4f7fc' },
  containerLoading: { flex: 1, backgroundColor: '#f4f7fc', justifyContent: 'center', alignItems: 'center', padding: 20 },
  scrollContent: { padding: 20, paddingBottom: 32 },

  fotoContainer: { alignItems: 'center', marginTop: 12, marginBottom: 26 },
  avatarWrapper: { width: 104, height: 104, position: 'relative', alignItems: 'center', justifyContent: 'center' },
  avatarBig: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#065294',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
    overflow: 'hidden',
  },
  imageAvatar: { width: 100, height: 100, borderRadius: 50 },
  avatarTextBig: { fontSize: 36, fontWeight: 'bold', color: '#FFF' },
  changePhotoButton: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#00a385',
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#f4f7fc',
    zIndex: 10,
    elevation: 6,
  },
  fotoAjuda: { marginTop: 10, fontSize: 12, color: '#5a7590', fontWeight: '500' },

  containerFormulario: { flexDirection: 'column', gap: 14 },
  formContainer: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 20,
    gap: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  inputGroupContainer: { marginBottom: 2 },
  label: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#5a7590',
    marginBottom: 5,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  inputWrapper: {
    position: 'relative',
    justifyContent: 'center',
  },
  inputIcon: {
    position: 'absolute',
    left: 12,
    zIndex: 1,
  },
  inputIconRight: {
    position: 'absolute',
    right: 12,
    zIndex: 1,
  },
  inp: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#dbe3ec',
    borderRadius: 8,
    paddingLeft: 38,
    paddingRight: 12,
    fontSize: 14,
    height: 46,
    color: '#0d1f30',
  },
  inpSelect: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#dbe3ec',
    borderRadius: 8,
    paddingLeft: 38,
    paddingRight: 34,
    height: 46,
    justifyContent: 'center',
  },
  selectText: { fontSize: 14, color: '#0d1f30', fontWeight: '500' },
  selectPlaceholder: { fontSize: 14, color: '#9bb0c4' },
  inputDisabled: {
    backgroundColor: '#ECEFF1',
    color: '#78909C',
  },

  notaTipoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(0, 163, 133, 0.12)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 2,
  },
  notaTipoTexto: {
    flex: 1,
    fontSize: 12.5,
    color: '#00695C',
    fontWeight: '600',
    lineHeight: 17,
  },

  footer: { paddingHorizontal: 20, paddingVertical: 16, backgroundColor: '#f4f7fc' },
  btnGuardar: {
    backgroundColor: '#065294',
    borderRadius: 8,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnGuardarText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '700',
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(13, 31, 48, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 20,
    width: '100%',
    maxWidth: 360,
    elevation: 5,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0d1f30',
    marginBottom: 12,
    textAlign: 'center',
  },
  modalOpcao: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F6',
  },
  modalOpcaoText: {
    fontSize: 15,
    color: '#334e68',
    fontWeight: '500',
  },
  modalOpcaoAtiva: {
    color: '#00a385',
    fontWeight: '700',
  },
  modalCancelar: {
    marginTop: 14,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#FFEBEE',
    alignItems: 'center',
  },
  modalCancelarText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#C62828',
  },
});
