import { writeBatch, doc } from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
import { db, auth } from '../services/firebase';
import { DailyLog } from '../types';

// UIDs deben coincidir con los definidos en App.tsx
const DEMO_1_UID = 'JDzx9vojl2dlKs5sg0gInEhRiHF3';
const DEMO_2_UID = 'K9xL2vPq5mZ8jR3wT7nB4cE1aD6s';
const DEMO_3_UID = 'PerfectStreak2025';
const DEMO_4_UID = 'InconsistentStreak2025';

const DEMO_1_META = {
  uid: DEMO_1_UID,
  displayName: 'Usuario Demo 1',
  email: 'demo@surreal.horizons',
  photoURL: null,
  initial: 'D1'
};

const DEMO_2_META = {
  uid: DEMO_2_UID,
  displayName: 'Usuario Demo 2',
  email: 'demo2@surreal.horizons',
  photoURL: null,
  initial: 'D2'
};

const CATEGORIES = ["Salud", "Trabajo", "Intelectual", "Espiritual", "Social", "General"];

const REFLECTIONS_DEMO_2 = [
  "Me sentí un poco cansado hoy, pero logré terminar las tareas principales.",
  "Buen entrenamiento, la energía subió después del mediodía.",
  "Necesito organizar mejor mi sueño, me estoy acostando muy tarde.",
  "Día productivo en el trabajo, aunque descuidé un poco la dieta.",
  "Salí a caminar para despejar la mente, funcionó muy bien.",
  "Un poco de ansiedad por la mañana, pero la meditación ayudó.",
  "Cena con la familia, gran momento para desconectar.",
  "Me costó concentrarme hoy, demasiadas distracciones.",
  "Logré leer 20 páginas de mi libro, objetivo cumplido.",
  "Me siento motivado para empezar la semana con fuerza.",
  "Hoy fue un día difícil, pero mañana será mejor.",
  "Demasiado tiempo en redes sociales, debo controlarlo.",
  "Hice yoga por primera vez, me sentí genial.",
  "Olvidé tomar agua suficiente, me duele un poco la cabeza.",
  "Charla inspiradora con un amigo, me dio nuevas ideas."
];

const REFLECTIONS_DEMO_1 = [
  "Día de alto rendimiento. Foco total y energía al 100%.",
  "Rutina de mañana impecable. Me siento imparable.",
  "Excelente sesión de gimnasio, superé mi marca personal.",
  "Dormí 8 horas profundas, la recuperación fue clave.",
  "Claridad mental absoluta durante la sesión de trabajo profundo.",
  "Agradecido por el progreso de esta semana.",
  "Equilibrio perfecto entre trabajo y descanso hoy.",
  "La visualización matutina me ayudó a mantenerme enfocado.",
  "Terminé el proyecto importante antes de la fecha límite.",
  "Sesión de lectura muy productiva, aprendí conceptos clave.",
  "Me sentí en 'flow' durante horas. Gran satisfacción.",
  "Dieta limpia y entrenamiento intenso. El cuerpo responde bien.",
  "Networking efectivo hoy, nuevas oportunidades a la vista.",
  "Revisión semanal completada, todo en orden para la próxima semana.",
  "Meditación profunda, gran sensación de paz interior."
];

const generateRandomLog = (dateStr: string, isHighPerformer: boolean): DailyLog => {
  const isWeekend = new Date(dateStr).getDay() % 6 === 0;
  
  // Perfil Demo 2: Usuario promedio (fluctuaciones normales)
  // Perfil Demo 1: Alto rendimiento (valores consistentemente altos)
  
  const baseMood = isHighPerformer ? (isWeekend ? 90 : 80) : (isWeekend ? 75 : 60);
  const volatility = isHighPerformer ? 5 : 20; 

  const getMetric = (base: number) => Math.min(100, Math.max(0, base + Math.floor(Math.random() * volatility * 2) - volatility));

  const mood = getMetric(baseMood);
  const energy = getMetric(mood - 5); 
  const sleep = getMetric(isHighPerformer ? 85 : 65);
  
  const sport = isHighPerformer 
    ? (Math.random() > 0.2 ? getMetric(85) : 0) // Muy activo
    : (Math.random() > 0.6 ? getMetric(60) : 0); // Actividad moderada

  const reflectionList = isHighPerformer ? REFLECTIONS_DEMO_1 : REFLECTIONS_DEMO_2;
  const reflection = Math.random() > 0.3 ? reflectionList[Math.floor(Math.random() * reflectionList.length)] : "";

  // Objetivos
  const completedCount = isHighPerformer 
    ? Math.floor(Math.random() * 2) + 8 // 8 a 10 objetivos
    : Math.floor(Math.random() * 5) + 2; // 2 a 6 objetivos
  
  const totalGoals = 10;
  
  const generateGoals = (count: number, prefix: string) => {
    return Array(count).fill(null).map((_, i) => ({
        tarea: `${prefix} ${i + 1}`,
        categoria: CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)]
    }));
  };

  return {
    fecha: dateStr,
    timestamp: new Date(dateStr).getTime(),
    estado_animo: mood,
    nivel_energia: energy,
    nivel_deporte: sport,
    calidad_sueno: sleep,
    social_confort: getMetric(isHighPerformer ? 75 : 55),
    nivel_motivacion: getMetric(isHighPerformer ? 85 : 50),
    nivel_concentracion: getMetric(isHighPerformer ? 90 : 60),
    regulacion_emocional: getMetric(isHighPerformer ? 85 : 55),
    reflexion: reflection,
    progreso_porcentaje: Math.round((completedCount / totalGoals) * 100),
    objetivos_completados: generateGoals(completedCount, "Tarea Completada"),
    objetivos_pendientes: generateGoals(totalGoals - completedCount, "Tarea Pendiente"),
  };
};

export const seedDemoUsers = async (): Promise<{success: boolean, error?: string}> => {
  if (!db || !auth) {
    return { success: false, error: "Database not initialized" };
  }

  // Ensure we are at least logged in anonymously to pass basic rules
  if (!auth.currentUser) {
    try {
      await signInAnonymously(auth);
    } catch (e) {
      console.warn("Could not sign in anonymously:", e);
    }
  }
  
  try {
    const today = new Date();
    console.log("Iniciando generación de datos para Demos 1, 2, 3 y 4...");

    // Helper para manejar batches de Firestore (max 500 ops)
    let batch = writeBatch(db);
    let opCount = 0;

    const commitAndResetBatch = async () => {
        if (opCount > 0) {
            await batch.commit();
            batch = writeBatch(db);
            opCount = 0;
        }
    };

    const addToBatch = async (ref: any, data: any) => {
        batch.set(ref, data);
        opCount++;
        if (opCount >= 450) { // Margen de seguridad antes de 500
            await commitAndResetBatch();
        }
    };

    // 0. CREAR DOCUMENTOS RAÍZ DE LOS USUARIOS (Para que aparezcan en la colección 'users')
    // Demo 3
    await addToBatch(doc(db, 'users', DEMO_3_UID), {
      uid: DEMO_3_UID,
      displayName: 'Usuario Demo 3',
      email: 'demo3@surreal.horizons',
      createdAt: new Date('2024-12-31').toISOString(),
      photoURL: null,
      isDemo: true
    });
    // Demo 4
    await addToBatch(doc(db, 'users', DEMO_4_UID), {
      uid: DEMO_4_UID,
      displayName: 'Usuario Demo 4',
      email: 'demo4@surreal.horizons',
      createdAt: new Date('2024-12-31').toISOString(),
      photoURL: null,
      isDemo: true
    });

    // 1. Generar registros para Demo 1 y Demo 2 (Últimos 60 días)
    const DAYS_TO_GENERATE_SHORT = 60;
    
    for (let i = 0; i < DAYS_TO_GENERATE_SHORT; i++) {
      const d = new Date();
      d.setDate(today.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];

      // Demo 1
      const log1 = generateRandomLog(dateStr, true);
      const ref1 = doc(db, 'users', DEMO_1_UID, 'daily_logs', dateStr);
      await addToBatch(ref1, log1);

      // Demo 2
      const log2 = generateRandomLog(dateStr, false);
      const ref2 = doc(db, 'users', DEMO_2_UID, 'daily_logs', dateStr);
      await addToBatch(ref2, log2);
    }

    // 2. Generar AÑO COMPLETO 2025 para Demo 3 y Demo 4
    const start2025 = new Date('2025-01-01');
    const end2025 = new Date('2025-12-31');
    
    // Clonar fecha para iterar sin modificar la original incorrectamente
    const iterDate = new Date(start2025);

    while (iterDate <= end2025) {
        const dateStr = iterDate.toISOString().split('T')[0];

        // DEMO 3: Racha Perfecta (100% de los días, métricas altas)
        const log3 = generateRandomLog(dateStr, true); 
        log3.estado_animo = Math.min(100, Math.max(85, log3.estado_animo || 90)); // 85-100
        log3.progreso_porcentaje = 100; // Siempre completa objetivos
        const ref3 = doc(db, 'users', DEMO_3_UID, 'daily_logs', dateStr);
        await addToBatch(ref3, log3);

        // DEMO 4: Inconsistente (Solo algunos días, métricas promedio)
        // 60% de probabilidad de tener registro
        if (Math.random() > 0.4) {
            const log4 = generateRandomLog(dateStr, false); // Usuario promedio
            const ref4 = doc(db, 'users', DEMO_4_UID, 'daily_logs', dateStr);
            await addToBatch(ref4, log4);
        }

        // Avanzar al siguiente día
        iterDate.setDate(iterDate.getDate() + 1);
    }

    // 3. Configurar objetivos por defecto para todos
    const goalsData = {
      updatedAt: Date.now(),
      goals: [
        { id: 1, text: "Leer 20 min", category: "Intelectual", completed: false, resourceKey: 'reading' },
        { id: 2, text: "Entrenamiento físico", category: "Salud", completed: false, resourceKey: 'exercise' },
        { id: 3, text: "Meditación", category: "Espiritual", completed: false, resourceKey: 'meditation' }
      ]
    };

    await addToBatch(doc(db, 'users', DEMO_1_UID, 'Set_goals', 'current'), goalsData);
    await addToBatch(doc(db, 'users', DEMO_2_UID, 'Set_goals', 'current'), goalsData);
    await addToBatch(doc(db, 'users', DEMO_3_UID, 'Set_goals', 'current'), goalsData);
    await addToBatch(doc(db, 'users', DEMO_4_UID, 'Set_goals', 'current'), goalsData);

    // 4. Establecer Conexiones (Demo 1 <-> Demo 2)
    await addToBatch(doc(db, 'users', DEMO_1_UID, 'outgoing_connections', DEMO_2_META.email), {
      email: DEMO_2_META.email,
      addedAt: Date.now()
    });
    await addToBatch(doc(db, 'users', DEMO_2_UID, 'incoming_connections', DEMO_1_UID), {
      ownerUid: DEMO_1_UID,
      displayName: DEMO_1_META.displayName,
      email: DEMO_1_META.email,
      initial: DEMO_1_META.initial
    });

    await addToBatch(doc(db, 'users', DEMO_2_UID, 'outgoing_connections', DEMO_1_META.email), {
      email: DEMO_1_META.email,
      addedAt: Date.now()
    });
    await addToBatch(doc(db, 'users', DEMO_1_UID, 'incoming_connections', DEMO_2_UID), {
      ownerUid: DEMO_2_UID,
      displayName: DEMO_2_META.displayName,
      email: DEMO_2_META.email,
      initial: DEMO_2_META.initial
    });

    // Final Commit
    await commitAndResetBatch();
    console.log("Datos generados exitosamente para Demo 1, 2, 3 y 4.");
    return { success: true };

  } catch (error: any) {
    console.error("Error al generar datos demo:", error);
    // Return specific error code for UI handling
    if (error.code === 'permission-denied') {
        return { success: false, error: 'permission-denied' };
    }
    return { success: false, error: error.message };
  }
};