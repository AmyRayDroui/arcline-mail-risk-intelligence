import { Link } from 'react-router-dom';
import type { Entity, EntityType, Relationship } from '@mri/shared';
import { ENTITY_TYPES } from '@mri/shared';
import btnStyles from '../../components/Button.module.css';
import { ASSERTION_NOTE, ENTITY_GROUP, RELATION_PHRASE } from '../../lib/labels.ts';
import styles from './ConnectionList.module.css';

const ENTITY_ORDER = Object.keys(ENTITY_TYPES) as EntityType[];

interface ConnectionListProps {
  entities: Entity[];
  relationships: Relationship[];
}

export function ConnectionList({ entities, relationships }: ConnectionListProps) {
  const entityMap = new Map<string, Entity>();
  for (const entity of entities) {
    entityMap.set(entity.key, entity);
  }

  const grouped = new Map<EntityType, Entity[]>();
  for (const entity of entities) {
    const list = grouped.get(entity.type) ?? [];
    list.push(entity);
    grouped.set(entity.type, list);
  }

  return (
    <section className={styles.block} aria-label="Who and what is connected">
      <h2 className={styles.heading}>Who and what is connected</h2>
      {relationships.length === 0 ? (
        <p className={styles.empty}>No connections extracted from this email.</p>
      ) : (
        <ul className={styles.rels}>
          {relationships.map((rel, index) => {
            const fromEntity = entityMap.get(rel.fromKey);
            const toEntity = entityMap.get(rel.toKey);
            const fromName = fromEntity?.name ?? rel.fromKey;
            const toName = toEntity?.name ?? rel.toKey;
            const note = ASSERTION_NOTE[rel.assertion];
            return (
              <li
                key={`${rel.fromKey}-${rel.type}-${rel.toKey}-${index}`}
                className={styles.relItem}
              >
                <Link
                  to={`/connections?node=${encodeURIComponent(rel.fromKey)}`}
                  className={styles.entityLink}
                >
                  {fromName}
                </Link>{' '}
                <span>{RELATION_PHRASE[rel.type]}</span>{' '}
                <Link
                  to={`/connections?node=${encodeURIComponent(rel.toKey)}`}
                  className={styles.entityLink}
                >
                  {toName}
                </Link>
                {note ? <span className={styles.assertion}> ({note})</span> : null}
              </li>
            );
          })}
        </ul>
      )}

      {entities.length > 0 ? (
        <div className={styles.groups}>
          {ENTITY_ORDER.map((type) => {
            const items = grouped.get(type);
            if (!items || items.length === 0) return null;
            return (
              <div key={type}>
                <h3 className={styles.groupTitle}>{ENTITY_GROUP[type]}</h3>
                <ul className={styles.chips}>
                  {items.map((entity) => (
                    <li key={entity.key}>
                      <Link
                        to={`/connections?node=${encodeURIComponent(entity.key)}`}
                        className={styles.chipLink}
                      >
                        {entity.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className={styles.actions}>
        <Link to="/connections" className={btnStyles.btn}>
          Show in connections
        </Link>
      </div>
    </section>
  );
}
