use std::cmp::Ordering;
use std::collections::BinaryHeap;

#[derive(Eq)]
struct Task {
    name: String,
    priority: i32,
}

impl Ord for Task {
    fn cmp(&self, other: &Self) -> Ordering {
        other.priority.cmp(&self.priority).then_with(|| self.name.cmp(&other.name))
    }
}

impl PartialOrd for Task {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

impl PartialEq for Task {
    fn eq(&self, other: &Self) -> bool {
        self.priority == other.priority && self.name == other.name
    }
}

fn main() {
    let mut queue: BinaryHeap<Task> = BinaryHeap::new();
    queue.push(Task { name: "write docs".into(), priority: 2 });
    queue.push(Task { name: "ship release".into(), priority: 1 });

    while let Some(task) = queue.pop() {
        println!("{} (priority {})", task.name, task.priority);
    }
}
