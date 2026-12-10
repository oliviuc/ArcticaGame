# Priorities

When goals conflict, the earlier one wins:

1. Correctness and stability
2. Simplicity and maintainability
3. Performance and memory (mobile first)
4. Modular, scalable architecture
5. Fast AI-assisted development (code that's easy to find and change in small pieces)
6. Visual quality

**Never overengineer.** Build for the current requirement, not hypothetical ones. Add complexity (abstractions, layers, ECS, pooling, workers) only when a real need or a measurement justifies it, and say what it was. Consider a shared abstraction at the third similar case, not the second.
