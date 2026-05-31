"use client"

import { useEffect, useRef, useCallback, useState } from "react"

// ==================== TYPES ====================
interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  alpha: number
  color: string
  life: number
}

interface Obstacle {
  x: number
  y: number
  width: number
  height: number
  type: "wall" | "gap" | "laser" | "geometric"
  subType?: number
  rotation?: number
  rotationSpeed?: number
}

interface Orb {
  x: number
  y: number
  radius: number
  collected: boolean
  pulse: number
}

interface BackgroundShape {
  x: number
  y: number
  size: number
  rotation: number
  rotationSpeed: number
  type: number
  speed: number
  alpha: number
}

interface DimensionTheme {
  name: string
  primary: string
  secondary: string
  accent: string
  glow: string
  background: string
}

// ==================== GAME CONSTANTS ====================
const GRAVITY = 0.6
const JUMP_FORCE = -14
const INITIAL_SPEED = 6
const MAX_SPEED = 16
const SPEED_INCREMENT = 0.001
const GROUND_HEIGHT = 100
const PLAYER_SIZE = 40
const DIMENSIONAL_SHIFT_INTERVAL = 30000 // 30 seconds

const DIMENSION_THEMES: DimensionTheme[] = [
  {
    name: "Void Purple",
    primary: "#a855f7",
    secondary: "#7c3aed",
    accent: "#c084fc",
    glow: "#d946ef",
    background: "#0f0720",
  },
  {
    name: "Cyber Cyan",
    primary: "#06b6d4",
    secondary: "#0891b2",
    accent: "#22d3ee",
    glow: "#67e8f9",
    background: "#042f2e",
  },
  {
    name: "Neon Pink",
    primary: "#ec4899",
    secondary: "#db2777",
    accent: "#f472b6",
    glow: "#f9a8d4",
    background: "#1f0a14",
  },
  {
    name: "Electric Blue",
    primary: "#3b82f6",
    secondary: "#2563eb",
    accent: "#60a5fa",
    glow: "#93c5fd",
    background: "#0c1929",
  },
  {
    name: "Matrix Green",
    primary: "#22c55e",
    secondary: "#16a34a",
    accent: "#4ade80",
    glow: "#86efac",
    background: "#052e16",
  },
]

export default function NeonRunnerGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gameStateRef = useRef({
    isPlaying: false,
    isPaused: false,
    score: 0,
    highScore: 0,
    speed: INITIAL_SPEED,
    distance: 0,
    lastTime: 0,
    dimensionIndex: 0,
    dimensionTransition: 0,
    nextDimensionIndex: 0,
    lastDimensionalShift: 0,
    isTransitioning: false,
  })

  const playerRef = useRef({
    x: 100,
    y: 0,
    vy: 0,
    isJumping: false,
    rotation: 0,
  })

  const [gameState, setGameState] = useState<"menu" | "playing" | "gameover">("menu")
  const [displayScore, setDisplayScore] = useState(0)
  const [displayHighScore, setDisplayHighScore] = useState(0)
  const [currentDimension, setCurrentDimension] = useState("Void Purple")

  const particlesRef = useRef<Particle[]>([])
  const obstaclesRef = useRef<Obstacle[]>([])
  const orbsRef = useRef<Orb[]>([])
  const backgroundShapesRef = useRef<BackgroundShape[]>([])
  const animationFrameRef = useRef<number>(0)

  // ==================== UTILITY FUNCTIONS ====================
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t

  const lerpColor = (color1: string, color2: string, t: number) => {
    const hex1 = color1.replace("#", "")
    const hex2 = color2.replace("#", "")
    const r1 = parseInt(hex1.substring(0, 2), 16)
    const g1 = parseInt(hex1.substring(2, 4), 16)
    const b1 = parseInt(hex1.substring(4, 6), 16)
    const r2 = parseInt(hex2.substring(0, 2), 16)
    const g2 = parseInt(hex2.substring(2, 4), 16)
    const b2 = parseInt(hex2.substring(4, 6), 16)
    const r = Math.round(lerp(r1, r2, t))
    const g = Math.round(lerp(g1, g2, t))
    const b = Math.round(lerp(b1, b2, t))
    return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`
  }

  const getCurrentTheme = useCallback(() => {
    const gs = gameStateRef.current
    if (!gs.isTransitioning) {
      return DIMENSION_THEMES[gs.dimensionIndex]
    }
    const current = DIMENSION_THEMES[gs.dimensionIndex]
    const next = DIMENSION_THEMES[gs.nextDimensionIndex]
    const t = gs.dimensionTransition
    return {
      name: t > 0.5 ? next.name : current.name,
      primary: lerpColor(current.primary, next.primary, t),
      secondary: lerpColor(current.secondary, next.secondary, t),
      accent: lerpColor(current.accent, next.accent, t),
      glow: lerpColor(current.glow, next.glow, t),
      background: lerpColor(current.background, next.background, t),
    }
  }, [])

  // ==================== INITIALIZATION ====================
  const initBackgroundShapes = useCallback((canvas: HTMLCanvasElement) => {
    backgroundShapesRef.current = []
    for (let i = 0; i < 15; i++) {
      backgroundShapesRef.current.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        size: 20 + Math.random() * 60,
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 0.02,
        type: Math.floor(Math.random() * 4),
        speed: 0.5 + Math.random() * 1.5,
        alpha: 0.1 + Math.random() * 0.2,
      })
    }
  }, [])

  const resetGame = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    gameStateRef.current = {
      isPlaying: true,
      isPaused: false,
      score: 0,
      highScore: gameStateRef.current.highScore,
      speed: INITIAL_SPEED,
      distance: 0,
      lastTime: performance.now(),
      dimensionIndex: 0,
      dimensionTransition: 0,
      nextDimensionIndex: 0,
      lastDimensionalShift: performance.now(),
      isTransitioning: false,
    }

    playerRef.current = {
      x: 100,
      y: canvas.height - GROUND_HEIGHT - PLAYER_SIZE,
      vy: 0,
      isJumping: false,
      rotation: 0,
    }

    particlesRef.current = []
    obstaclesRef.current = []
    orbsRef.current = []
    initBackgroundShapes(canvas)

    setGameState("playing")
    setDisplayScore(0)
    setCurrentDimension(DIMENSION_THEMES[0].name)
  }, [initBackgroundShapes])

  // ==================== SPAWNING ====================
  const spawnObstacle = useCallback((canvas: HTMLCanvasElement) => {
    const types: ("wall" | "gap" | "laser" | "geometric")[] = ["wall", "gap", "laser", "geometric"]
    const type = types[Math.floor(Math.random() * types.length)]
    const groundY = canvas.height - GROUND_HEIGHT

    const obstacle: Obstacle = {
      x: canvas.width + 50,
      y: groundY,
      width: 30,
      height: 60,
      type,
      rotation: 0,
      rotationSpeed: 0,
    }

    switch (type) {
      case "wall":
        obstacle.width = 25 + Math.random() * 20
        obstacle.height = 50 + Math.random() * 40
        obstacle.y = groundY - obstacle.height
        break
      case "gap":
        obstacle.width = 80 + Math.random() * 40
        obstacle.height = GROUND_HEIGHT + 20
        obstacle.y = groundY
        break
      case "laser":
        obstacle.width = 8
        obstacle.height = 80 + Math.random() * 60
        obstacle.y = groundY - obstacle.height - 10 - Math.random() * 30
        break
      case "geometric":
        obstacle.subType = Math.floor(Math.random() * 3)
        obstacle.width = 40 + Math.random() * 30
        obstacle.height = obstacle.width
        obstacle.y = groundY - obstacle.height - Math.random() * 50
        obstacle.rotation = Math.random() * Math.PI * 2
        obstacle.rotationSpeed = (Math.random() - 0.5) * 0.05
        break
    }

    obstaclesRef.current.push(obstacle)
  }, [])

  const spawnOrb = useCallback((canvas: HTMLCanvasElement) => {
    const groundY = canvas.height - GROUND_HEIGHT
    orbsRef.current.push({
      x: canvas.width + 50,
      y: groundY - 60 - Math.random() * 100,
      radius: 15,
      collected: false,
      pulse: Math.random() * Math.PI * 2,
    })
  }, [])

  const spawnParticle = useCallback((x: number, y: number, color: string, count: number = 1) => {
    for (let i = 0; i < count; i++) {
      particlesRef.current.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 8,
        vy: (Math.random() - 0.5) * 8,
        size: 2 + Math.random() * 4,
        alpha: 1,
        color,
        life: 1,
      })
    }
  }, [])

  // ==================== GAME LOGIC ====================
  const jump = useCallback(() => {
    const player = playerRef.current
    const gs = gameStateRef.current
    if (!player.isJumping && gs.isPlaying && !gs.isPaused) {
      player.vy = JUMP_FORCE
      player.isJumping = true
      const theme = getCurrentTheme()
      spawnParticle(player.x + PLAYER_SIZE / 2, player.y + PLAYER_SIZE, theme.glow, 8)
    }
  }, [getCurrentTheme, spawnParticle])

  const checkCollision = useCallback(
    (canvas: HTMLCanvasElement) => {
      const player = playerRef.current
      const theme = getCurrentTheme()

      // Check obstacle collision
      for (const obs of obstaclesRef.current) {
        if (obs.type === "gap") {
          // Gap collision - fall into gap
          if (
            player.x + PLAYER_SIZE > obs.x &&
            player.x < obs.x + obs.width &&
            player.y + PLAYER_SIZE >= canvas.height - GROUND_HEIGHT
          ) {
            return true
          }
        } else {
          // Regular collision
          const playerRight = player.x + PLAYER_SIZE
          const playerBottom = player.y + PLAYER_SIZE
          const obsRight = obs.x + obs.width
          const obsBottom = obs.y + obs.height

          if (player.x < obsRight && playerRight > obs.x && player.y < obsBottom && playerBottom > obs.y) {
            spawnParticle(player.x + PLAYER_SIZE / 2, player.y + PLAYER_SIZE / 2, theme.accent, 20)
            return true
          }
        }
      }

      // Check orb collection
      for (const orb of orbsRef.current) {
        if (orb.collected) continue
        const dx = player.x + PLAYER_SIZE / 2 - orb.x
        const dy = player.y + PLAYER_SIZE / 2 - orb.y
        const dist = Math.sqrt(dx * dx + dy * dy)
        if (dist < PLAYER_SIZE / 2 + orb.radius) {
          orb.collected = true
          gameStateRef.current.score += 50
          spawnParticle(orb.x, orb.y, theme.glow, 15)
        }
      }

      return false
    },
    [getCurrentTheme, spawnParticle]
  )

  // ==================== RENDERING ====================
  const drawBackground = useCallback(
    (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => {
      const theme = getCurrentTheme()

      // Gradient background
      const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height)
      gradient.addColorStop(0, theme.background)
      gradient.addColorStop(1, lerpColor(theme.background, "#000000", 0.3))
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, canvas.width, canvas.height)

      // Background shapes (parallax)
      ctx.save()
      for (const shape of backgroundShapesRef.current) {
        ctx.globalAlpha = shape.alpha
        ctx.strokeStyle = theme.primary
        ctx.lineWidth = 2
        ctx.translate(shape.x, shape.y)
        ctx.rotate(shape.rotation)

        ctx.beginPath()
        switch (shape.type) {
          case 0: // Triangle
            ctx.moveTo(0, -shape.size / 2)
            ctx.lineTo(shape.size / 2, shape.size / 2)
            ctx.lineTo(-shape.size / 2, shape.size / 2)
            ctx.closePath()
            break
          case 1: // Square
            ctx.rect(-shape.size / 2, -shape.size / 2, shape.size, shape.size)
            break
          case 2: // Hexagon
            for (let i = 0; i < 6; i++) {
              const angle = (i * Math.PI) / 3
              const x = (Math.cos(angle) * shape.size) / 2
              const y = (Math.sin(angle) * shape.size) / 2
              if (i === 0) ctx.moveTo(x, y)
              else ctx.lineTo(x, y)
            }
            ctx.closePath()
            break
          case 3: // Circle
            ctx.arc(0, 0, shape.size / 2, 0, Math.PI * 2)
            break
        }
        ctx.stroke()

        ctx.setTransform(1, 0, 0, 1, 0, 0)
      }
      ctx.restore()

      // Grid lines (perspective effect)
      ctx.strokeStyle = theme.secondary
      ctx.lineWidth = 1
      ctx.globalAlpha = 0.3
      const gridSpacing = 80
      const offset = (gameStateRef.current.distance * 0.5) % gridSpacing
      for (let x = -offset; x < canvas.width + gridSpacing; x += gridSpacing) {
        ctx.beginPath()
        ctx.moveTo(x, canvas.height - GROUND_HEIGHT)
        ctx.lineTo(x - 100, canvas.height)
        ctx.stroke()
      }
      ctx.globalAlpha = 1
    },
    [getCurrentTheme]
  )

  const drawGround = useCallback(
    (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => {
      const theme = getCurrentTheme()
      const groundY = canvas.height - GROUND_HEIGHT

      // Ground glow
      const glowGradient = ctx.createLinearGradient(0, groundY - 20, 0, groundY + 10)
      glowGradient.addColorStop(0, "transparent")
      glowGradient.addColorStop(1, theme.primary + "40")
      ctx.fillStyle = glowGradient
      ctx.fillRect(0, groundY - 20, canvas.width, 30)

      // Main ground line
      ctx.strokeStyle = theme.primary
      ctx.lineWidth = 3
      ctx.shadowColor = theme.glow
      ctx.shadowBlur = 15
      ctx.beginPath()
      ctx.moveTo(0, groundY)
      ctx.lineTo(canvas.width, groundY)
      ctx.stroke()
      ctx.shadowBlur = 0

      // Ground pattern
      const patternOffset = (gameStateRef.current.distance * 2) % 40
      ctx.strokeStyle = theme.secondary
      ctx.lineWidth = 1
      ctx.globalAlpha = 0.5
      for (let x = -patternOffset; x < canvas.width; x += 40) {
        ctx.beginPath()
        ctx.moveTo(x, groundY + 5)
        ctx.lineTo(x + 20, groundY + GROUND_HEIGHT / 2)
        ctx.stroke()
      }
      ctx.globalAlpha = 1
    },
    [getCurrentTheme]
  )

  const drawPlayer = useCallback(
    (ctx: CanvasRenderingContext2D) => {
      const player = playerRef.current
      const theme = getCurrentTheme()

      ctx.save()
      ctx.translate(player.x + PLAYER_SIZE / 2, player.y + PLAYER_SIZE / 2)
      ctx.rotate(player.rotation)

      // Glow effect
      ctx.shadowColor = theme.glow
      ctx.shadowBlur = 25

      // Outer glow
      ctx.fillStyle = theme.primary + "30"
      ctx.fillRect(-PLAYER_SIZE / 2 - 5, -PLAYER_SIZE / 2 - 5, PLAYER_SIZE + 10, PLAYER_SIZE + 10)

      // Main cube
      const gradient = ctx.createLinearGradient(-PLAYER_SIZE / 2, -PLAYER_SIZE / 2, PLAYER_SIZE / 2, PLAYER_SIZE / 2)
      gradient.addColorStop(0, theme.primary)
      gradient.addColorStop(0.5, theme.accent)
      gradient.addColorStop(1, theme.secondary)
      ctx.fillStyle = gradient
      ctx.fillRect(-PLAYER_SIZE / 2, -PLAYER_SIZE / 2, PLAYER_SIZE, PLAYER_SIZE)

      // Border
      ctx.strokeStyle = theme.glow
      ctx.lineWidth = 3
      ctx.strokeRect(-PLAYER_SIZE / 2, -PLAYER_SIZE / 2, PLAYER_SIZE, PLAYER_SIZE)

      // Inner detail
      ctx.strokeStyle = theme.glow + "80"
      ctx.lineWidth = 1
      ctx.strokeRect(-PLAYER_SIZE / 4, -PLAYER_SIZE / 4, PLAYER_SIZE / 2, PLAYER_SIZE / 2)

      ctx.shadowBlur = 0
      ctx.restore()
    },
    [getCurrentTheme]
  )

  const drawObstacles = useCallback(
    (ctx: CanvasRenderingContext2D) => {
      const theme = getCurrentTheme()

      for (const obs of obstaclesRef.current) {
        ctx.save()
        ctx.shadowColor = theme.glow
        ctx.shadowBlur = 10

        switch (obs.type) {
          case "wall":
            // Energy wall
            const wallGradient = ctx.createLinearGradient(obs.x, obs.y, obs.x + obs.width, obs.y + obs.height)
            wallGradient.addColorStop(0, theme.accent)
            wallGradient.addColorStop(0.5, theme.primary)
            wallGradient.addColorStop(1, theme.accent)
            ctx.fillStyle = wallGradient
            ctx.fillRect(obs.x, obs.y, obs.width, obs.height)
            ctx.strokeStyle = theme.glow
            ctx.lineWidth = 2
            ctx.strokeRect(obs.x, obs.y, obs.width, obs.height)
            break

          case "laser":
            // Vertical laser beam
            ctx.strokeStyle = theme.glow
            ctx.lineWidth = obs.width
            ctx.lineCap = "round"
            ctx.beginPath()
            ctx.moveTo(obs.x + obs.width / 2, obs.y)
            ctx.lineTo(obs.x + obs.width / 2, obs.y + obs.height)
            ctx.stroke()

            // Laser glow
            ctx.strokeStyle = theme.primary + "60"
            ctx.lineWidth = obs.width * 3
            ctx.stroke()
            break

          case "geometric":
            ctx.translate(obs.x + obs.width / 2, obs.y + obs.height / 2)
            ctx.rotate(obs.rotation || 0)
            ctx.fillStyle = theme.secondary
            ctx.strokeStyle = theme.glow
            ctx.lineWidth = 2

            ctx.beginPath()
            switch (obs.subType) {
              case 0: // Diamond
                ctx.moveTo(0, -obs.height / 2)
                ctx.lineTo(obs.width / 2, 0)
                ctx.lineTo(0, obs.height / 2)
                ctx.lineTo(-obs.width / 2, 0)
                break
              case 1: // Triangle
                ctx.moveTo(0, -obs.height / 2)
                ctx.lineTo(obs.width / 2, obs.height / 2)
                ctx.lineTo(-obs.width / 2, obs.height / 2)
                break
              case 2: // Pentagon
                for (let i = 0; i < 5; i++) {
                  const angle = (i * Math.PI * 2) / 5 - Math.PI / 2
                  const x = (Math.cos(angle) * obs.width) / 2
                  const y = (Math.sin(angle) * obs.height) / 2
                  if (i === 0) ctx.moveTo(x, y)
                  else ctx.lineTo(x, y)
                }
                break
            }
            ctx.closePath()
            ctx.fill()
            ctx.stroke()
            break
        }

        ctx.restore()
      }
    },
    [getCurrentTheme]
  )

  const drawOrbs = useCallback(
    (ctx: CanvasRenderingContext2D, time: number) => {
      const theme = getCurrentTheme()

      for (const orb of orbsRef.current) {
        if (orb.collected) continue

        ctx.save()
        const pulse = Math.sin(time * 0.005 + orb.pulse) * 0.2 + 1
        const radius = orb.radius * pulse

        // Outer glow
        ctx.shadowColor = theme.glow
        ctx.shadowBlur = 20

        // Orb gradient
        const gradient = ctx.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, radius)
        gradient.addColorStop(0, theme.glow)
        gradient.addColorStop(0.5, theme.accent)
        gradient.addColorStop(1, theme.primary + "80")

        ctx.fillStyle = gradient
        ctx.beginPath()
        ctx.arc(orb.x, orb.y, radius, 0, Math.PI * 2)
        ctx.fill()

        // Inner shine
        ctx.fillStyle = "#ffffff80"
        ctx.beginPath()
        ctx.arc(orb.x - radius / 3, orb.y - radius / 3, radius / 4, 0, Math.PI * 2)
        ctx.fill()

        ctx.restore()
      }
    },
    [getCurrentTheme]
  )

  const drawParticles = useCallback((ctx: CanvasRenderingContext2D) => {
    for (const p of particlesRef.current) {
      ctx.save()
      ctx.globalAlpha = p.alpha * p.life
      ctx.fillStyle = p.color
      ctx.shadowColor = p.color
      ctx.shadowBlur = 10
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }, [])

  const drawUI = useCallback(
    (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => {
      const theme = getCurrentTheme()
      const gs = gameStateRef.current

      // Score
      ctx.fillStyle = theme.glow
      ctx.font = "bold 24px monospace"
      ctx.textAlign = "left"
      ctx.shadowColor = theme.glow
      ctx.shadowBlur = 10
      ctx.fillText(`SCORE: ${Math.floor(gs.score)}`, 20, 40)

      // High Score
      ctx.fillStyle = theme.accent
      ctx.font = "16px monospace"
      ctx.fillText(`HIGH: ${Math.floor(gs.highScore)}`, 20, 65)

      // Dimension indicator
      ctx.fillStyle = theme.primary
      ctx.textAlign = "right"
      ctx.fillText(`DIMENSION: ${currentDimension}`, canvas.width - 20, 40)

      // Speed indicator
      ctx.fillStyle = theme.secondary
      ctx.fillText(`SPEED: ${gs.speed.toFixed(1)}x`, canvas.width - 20, 65)

      ctx.shadowBlur = 0

      // Dimensional shift progress bar
      const timeSinceShift = performance.now() - gs.lastDimensionalShift
      const progress = Math.min(timeSinceShift / DIMENSIONAL_SHIFT_INTERVAL, 1)
      const barWidth = 200
      const barHeight = 8
      const barX = canvas.width / 2 - barWidth / 2
      const barY = 20

      ctx.fillStyle = theme.background
      ctx.fillRect(barX, barY, barWidth, barHeight)
      ctx.fillStyle = gs.isTransitioning ? theme.glow : theme.primary
      ctx.fillRect(barX, barY, barWidth * progress, barHeight)
      ctx.strokeStyle = theme.accent
      ctx.lineWidth = 1
      ctx.strokeRect(barX, barY, barWidth, barHeight)

      ctx.fillStyle = theme.accent
      ctx.font = "10px monospace"
      ctx.textAlign = "center"
      ctx.fillText("DIMENSIONAL SHIFT", canvas.width / 2, barY + barHeight + 12)
    },
    [getCurrentTheme, currentDimension]
  )

  // ==================== GAME LOOP ====================
  const gameLoop = useCallback(
    (time: number) => {
      const canvas = canvasRef.current
      const ctx = canvas?.getContext("2d")
      if (!canvas || !ctx) return

      const gs = gameStateRef.current
      const player = playerRef.current
      const deltaTime = Math.min((time - gs.lastTime) / 16.67, 2)
      gs.lastTime = time

      if (gs.isPlaying && !gs.isPaused) {
        // Update speed
        gs.speed = Math.min(gs.speed + SPEED_INCREMENT * deltaTime, MAX_SPEED)
        gs.distance += gs.speed * deltaTime

        // Update score
        gs.score += gs.speed * 0.1 * deltaTime
        setDisplayScore(Math.floor(gs.score))

        // Dimensional shift
        const timeSinceShift = time - gs.lastDimensionalShift
        if (timeSinceShift >= DIMENSIONAL_SHIFT_INTERVAL && !gs.isTransitioning) {
          gs.isTransitioning = true
          gs.nextDimensionIndex = (gs.dimensionIndex + 1 + Math.floor(Math.random() * (DIMENSION_THEMES.length - 1))) % DIMENSION_THEMES.length
          gs.dimensionTransition = 0
        }

        if (gs.isTransitioning) {
          gs.dimensionTransition += 0.02 * deltaTime
          if (gs.dimensionTransition >= 1) {
            gs.dimensionIndex = gs.nextDimensionIndex
            gs.isTransitioning = false
            gs.dimensionTransition = 0
            gs.lastDimensionalShift = time
            setCurrentDimension(DIMENSION_THEMES[gs.dimensionIndex].name)
          }
        }

        // Update player physics
        player.vy += GRAVITY * deltaTime
        player.y += player.vy * deltaTime
        player.rotation += (player.isJumping ? 0.15 : 0.05) * deltaTime

        const groundY = canvas.height - GROUND_HEIGHT - PLAYER_SIZE
        if (player.y >= groundY) {
          player.y = groundY
          player.vy = 0
          player.isJumping = false
        }

        // Spawn obstacles and orbs
        const lastObs = obstaclesRef.current[obstaclesRef.current.length - 1]
        if (!lastObs || lastObs.x < canvas.width - 300 - Math.random() * 200) {
          spawnObstacle(canvas)
        }

        if (Math.random() < 0.01) {
          spawnOrb(canvas)
        }

        // Update obstacles
        for (const obs of obstaclesRef.current) {
          obs.x -= gs.speed * deltaTime
          if (obs.rotation !== undefined && obs.rotationSpeed) {
            obs.rotation += obs.rotationSpeed * deltaTime
          }
        }
        obstaclesRef.current = obstaclesRef.current.filter((o) => o.x + o.width > -50)

        // Update orbs
        for (const orb of orbsRef.current) {
          orb.x -= gs.speed * deltaTime
        }
        orbsRef.current = orbsRef.current.filter((o) => o.x + o.radius > -50 && !o.collected)

        // Update background shapes (parallax)
        for (const shape of backgroundShapesRef.current) {
          shape.x -= shape.speed * deltaTime
          shape.rotation += shape.rotationSpeed * deltaTime
          if (shape.x < -shape.size) {
            shape.x = canvas.width + shape.size
            shape.y = Math.random() * canvas.height
          }
        }

        // Update particles
        for (const p of particlesRef.current) {
          p.x += p.vx * deltaTime
          p.y += p.vy * deltaTime
          p.vy += 0.2 * deltaTime
          p.life -= 0.02 * deltaTime
        }
        particlesRef.current = particlesRef.current.filter((p) => p.life > 0)

        // Trail particles
        if (Math.random() < 0.3) {
          const theme = getCurrentTheme()
          spawnParticle(player.x, player.y + PLAYER_SIZE / 2, theme.primary, 1)
        }

        // Check collision
        if (checkCollision(canvas)) {
          gs.isPlaying = false
          if (gs.score > gs.highScore) {
            gs.highScore = gs.score
            setDisplayHighScore(Math.floor(gs.highScore))
            localStorage.setItem("neonRunnerHighScore", String(Math.floor(gs.highScore)))
          }
          setGameState("gameover")
          return
        }
      }

      // Render
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      drawBackground(ctx, canvas)
      drawGround(ctx, canvas)
      drawObstacles(ctx)
      drawOrbs(ctx, time)
      drawPlayer(ctx)
      drawParticles(ctx)
      if (gs.isPlaying) {
        drawUI(ctx, canvas)
      }

      animationFrameRef.current = requestAnimationFrame(gameLoop)
    },
    [
      checkCollision,
      drawBackground,
      drawGround,
      drawObstacles,
      drawOrbs,
      drawParticles,
      drawPlayer,
      drawUI,
      getCurrentTheme,
      spawnObstacle,
      spawnOrb,
      spawnParticle,
    ]
  )

  // ==================== EFFECTS ====================
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const resizeCanvas = () => {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
      initBackgroundShapes(canvas)
    }

    resizeCanvas()
    window.addEventListener("resize", resizeCanvas)

    // Load high score
    const savedHighScore = localStorage.getItem("neonRunnerHighScore")
    if (savedHighScore) {
      gameStateRef.current.highScore = parseInt(savedHighScore)
      setDisplayHighScore(parseInt(savedHighScore))
    }

    // Start animation for menu background
    animationFrameRef.current = requestAnimationFrame(gameLoop)

    return () => {
      window.removeEventListener("resize", resizeCanvas)
      cancelAnimationFrame(animationFrameRef.current)
    }
  }, [gameLoop, initBackgroundShapes])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault()
        if (gameState === "menu") {
          resetGame()
        } else if (gameState === "playing") {
          jump()
        } else if (gameState === "gameover") {
          resetGame()
        }
      }
    }

    const handleTouch = (e: TouchEvent) => {
      e.preventDefault()
      if (gameState === "menu") {
        resetGame()
      } else if (gameState === "playing") {
        jump()
      } else if (gameState === "gameover") {
        resetGame()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    window.addEventListener("touchstart", handleTouch, { passive: false })

    return () => {
      window.removeEventListener("keydown", handleKeyDown)
      window.removeEventListener("touchstart", handleTouch)
    }
  }, [gameState, jump, resetGame])

  return (
    <div className="relative w-full h-screen overflow-hidden bg-black">
      <canvas ref={canvasRef} className="absolute inset-0" />

      {/* Menu Overlay */}
      {gameState === "menu" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="text-center space-y-8 p-8">
            <h1 className="text-5xl md:text-7xl font-bold bg-gradient-to-r from-purple-500 via-pink-500 to-cyan-500 bg-clip-text text-transparent animate-pulse">
              NEON DIMENSION
            </h1>
            <p className="text-lg md:text-xl text-purple-300">Endless Runner</p>
            <div className="space-y-4">
              <p className="text-cyan-400 text-sm md:text-base">
                Press <span className="px-2 py-1 bg-purple-500/30 rounded border border-purple-500">SPACE</span> or{" "}
                <span className="px-2 py-1 bg-purple-500/30 rounded border border-purple-500">TAP</span> to jump
              </p>
              <p className="text-purple-400 text-xs md:text-sm">Collect orbs • Avoid obstacles • Survive the dimensional shifts</p>
            </div>
            <div className="pt-4">
              <p className="text-pink-400 text-lg">HIGH SCORE: {displayHighScore}</p>
            </div>
            <button
              onClick={resetGame}
              className="mt-8 px-8 py-4 text-xl font-bold text-white bg-gradient-to-r from-purple-600 to-pink-600 rounded-lg hover:from-purple-500 hover:to-pink-500 transition-all transform hover:scale-105 shadow-lg shadow-purple-500/50"
            >
              START GAME
            </button>
          </div>
        </div>
      )}

      {/* Game Over Overlay */}
      {gameState === "gameover" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="text-center space-y-6 p-8">
            <h2 className="text-4xl md:text-6xl font-bold text-red-500 animate-pulse">GAME OVER</h2>
            <div className="space-y-2">
              <p className="text-2xl md:text-3xl text-cyan-400">SCORE: {displayScore}</p>
              <p className="text-lg md:text-xl text-purple-400">HIGH SCORE: {displayHighScore}</p>
              {displayScore >= displayHighScore && displayScore > 0 && (
                <p className="text-xl text-yellow-400 animate-bounce">NEW HIGH SCORE!</p>
              )}
            </div>
            <button
              onClick={resetGame}
              className="mt-8 px-8 py-4 text-xl font-bold text-white bg-gradient-to-r from-cyan-600 to-purple-600 rounded-lg hover:from-cyan-500 hover:to-purple-500 transition-all transform hover:scale-105 shadow-lg shadow-cyan-500/50"
            >
              PLAY AGAIN
            </button>
            <p className="text-sm text-gray-400 mt-4">Press SPACE or TAP to restart</p>
          </div>
        </div>
      )}

      {/* Mobile Jump Button (visible during gameplay) */}
      {gameState === "playing" && (
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 md:hidden">
          <button
            onTouchStart={(e) => {
              e.preventDefault()
              jump()
            }}
            className="w-24 h-24 rounded-full bg-purple-500/30 border-2 border-purple-500 text-purple-300 text-lg font-bold active:bg-purple-500/50 transition-colors"
          >
            JUMP
          </button>
        </div>
      )}
    </div>
  )
}
