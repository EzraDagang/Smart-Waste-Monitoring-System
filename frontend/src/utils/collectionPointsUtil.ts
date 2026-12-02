import type {CollectionPoint} from "../services/collectionService.ts";

export class CollectionPointUtil{
    static getDisplayNameById(collectionPoints: CollectionPoint[], id: string){
        const point = collectionPoints.find((p) => id === p.id)
        if(point){
            return point?.isActive ? point.name : point.name + "(Deactivated)";
        }
        return "";
    }

    static getDisplayLabelById(collectionPoints: CollectionPoint[], id: string){
        const point = collectionPoints.find((p) => id === p.id)
        if(point){
            return point?.isActive ? point.label : point.label + "(Deactivated)";
        }
        return "";
    }
}